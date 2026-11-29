package vn.coopfood.kph.identity;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class IdentityAdminService {

    private static final Pattern USERNAME = Pattern.compile("[a-z0-9][a-z0-9._-]{2,63}");
    private final IdentityRepository repository;
    private final PasswordPolicy passwordPolicy;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;

    IdentityAdminService(IdentityRepository repository, Clock clock, PasswordPolicy passwordPolicy,
            PasswordEncoder passwordEncoder) {
        this.repository = repository;
        this.clock = clock;
        this.passwordPolicy = passwordPolicy;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    List<AdminUserResponse> listUsers(Authentication authentication) {
        requireChainAdmin(authentication);
        return repository.listAdminUsers();
    }

    @Transactional
    AdminUserResponse create(AdminUserRequests.Create request, Authentication authentication) {
        SessionPrincipal actor = requireMutationActor(authentication);
        String username = AdminInputs.text(request.username(), 64, "ADMIN_USERNAME_INVALID", "Username is invalid.")
                .toLowerCase(Locale.ROOT);
        if (!USERNAME.matcher(username).matches()) {
            throw problem(HttpStatus.UNPROCESSABLE_ENTITY, "ADMIN_USERNAME_INVALID", "Username is invalid.");
        }
        String displayName = displayName(request.displayName());
        String reason = AdminInputs.reason(request.reason());
        passwordPolicy.validate(request.temporaryPassword(), username);
        Instant now = clock.instant();
        UUID id = UUID.randomUUID();
        if (!repository.createUser(id, username, displayName, passwordEncoder.encode(request.temporaryPassword()), now)) {
            throw problem(HttpStatus.CONFLICT, "ADMIN_USERNAME_TAKEN", "The username is already used.");
        }
        repository.auditUser(actor.userId(), id, "USER_CREATED", reason, null, null, null, null, true, now);
        return repository.findAdminUser(id);
    }

    @Transactional
    AdminUserResponse update(UUID userId, AdminUserRequests.Update request, Authentication authentication) {
        SessionPrincipal actor = requireMutationActor(authentication);
        String name = displayName(request.displayName());
        String reason = AdminInputs.reason(request.reason());
        IdentityRepository.TargetUser target = lockUser(userId);
        if (!target.displayName().equals(name)) {
            Instant now = clock.instant();
            repository.updateDisplayName(userId, name, now);
            repository.auditUser(actor.userId(), userId, "USER_UPDATED", reason, "displayName", null, null, null, null, now);
        }
        return repository.findAdminUser(userId);
    }

    @Transactional
    AdminUserResponse reactivate(UUID userId, AdminUserRequests.Reason request, Authentication authentication) {
        SessionPrincipal actor = requireMutationActor(authentication);
        String reason = AdminInputs.reason(request.reason());
        if (lockUser(userId).active()) {
            throw problem(HttpStatus.CONFLICT, "ADMIN_USER_ALREADY_ACTIVE", "The user is already active.");
        }
        Instant now = clock.instant();
        repository.reactivateUser(userId, now);
        repository.auditUser(actor.userId(), userId, "USER_REACTIVATED", reason, null, null, null, false, true, now);
        return repository.findAdminUser(userId);
    }

    @Transactional
    void resetPassword(UUID userId, AdminUserRequests.Reset request, Authentication authentication) {
        SessionPrincipal actor = requireMutationActor(authentication);
        if (actor.userId().equals(userId)) {
            throw problem(HttpStatus.CONFLICT, "ADMIN_SELF_RESET_FORBIDDEN", "Use the own-password change operation.");
        }
        String reason = AdminInputs.reason(request.reason());
        IdentityRepository.TargetUser target = lockUser(userId);
        requireActiveTarget(target);
        passwordPolicy.validate(request.temporaryPassword(), target.username());
        Instant now = clock.instant();
        repository.resetPassword(userId, passwordEncoder.encode(request.temporaryPassword()), now);
        repository.auditUser(actor.userId(), userId, "CREDENTIAL_RESET", reason, null, null, null, null, null, now);
    }

    @Transactional
    AdminUserResponse setGlobalRole(UUID userId, GlobalRole role, AdminUserRequests.Grant request,
            Authentication authentication) {
        SessionPrincipal actor = requireMutationActor(authentication);
        String reason = AdminInputs.reason(request.reason());
        if (!request.active() && role == GlobalRole.CHAIN_ADMIN && actor.userId().equals(userId)) {
            throw problem(HttpStatus.CONFLICT, "ADMIN_SELF_ROLE_REVOKE_FORBIDDEN",
                    "A chain administrator cannot revoke their own chain role.");
        }
        IdentityRepository.TargetUser target = lockUser(userId);
        if (request.active()) requireActiveTarget(target);
        if (repository.setGlobalRole(userId, role, request.active())) {
            repository.auditUser(actor.userId(), userId, request.active() ? "GLOBAL_ROLE_GRANTED" : "GLOBAL_ROLE_REVOKED",
                    reason, null, role.name(), null, !request.active(), request.active(), clock.instant());
        }
        return repository.findAdminUser(userId);
    }

    @Transactional(readOnly = true)
    List<AdminRegionAssignmentResponse> listRegionAssignments(UUID userId, Authentication authentication) {
        requireChainAdmin(authentication);
        repository.findAdminUser(userId);
        return repository.listRegionAssignments(userId);
    }

    @Transactional
    List<AdminRegionAssignmentResponse> setRegionAssignment(UUID userId, UUID regionId, AdminUserRequests.Grant request,
            Authentication authentication) {
        SessionPrincipal actor = requireMutationActor(authentication);
        String reason = AdminInputs.reason(request.reason());
        IdentityRepository.TargetUser target = lockUser(userId);
        boolean regionActive = repository.lockRegionActive(regionId)
                .orElseThrow(() -> problem(HttpStatus.NOT_FOUND, "ADMIN_REGION_NOT_FOUND", "The region does not exist."));
        if (request.active()) {
            requireActiveTarget(target);
            if (!regionActive) {
                throw problem(HttpStatus.CONFLICT, "ADMIN_REGION_INACTIVE", "The region is inactive.");
            }
        }
        Instant now = clock.instant();
        if (repository.setRegionAssignment(userId, regionId, request.active(), now)) {
            repository.auditUser(actor.userId(), userId,
                    request.active() ? "REGION_MANAGER_GRANTED" : "REGION_MANAGER_REVOKED", reason, null, "REGION_MANAGER",
                    regionId, !request.active(), request.active(), now);
        }
        return repository.listRegionAssignments(userId);
    }

    @Transactional
    AdminUserResponse deactivate(
            UUID userId,
            UserDeactivateRequest request,
            Authentication authentication) {
        SessionPrincipal actor = requireMutationActor(authentication);
        String reason = normalizeReason(request.reason());
        if (actor.userId().equals(userId)) {
            throw problem(HttpStatus.CONFLICT, "USER_SELF_DEACTIVATION_FORBIDDEN",
                    "A chain administrator cannot deactivate their own account.");
        }

        requireActiveTarget(lockUser(userId));
        // The actor is a different active chain administrator and remains locked.
        // Include inactive stores to serialize this check with store activation.
        for (IdentityRepository.ManagedStore store : repository.lockStoresManagedBy(userId)) {
            if (store.active() && repository.activeStoreManagerIds(store.id()).size() <= 1) {
                throw problem(HttpStatus.CONFLICT, "LAST_STORE_MANAGER_REQUIRED",
                        "A user cannot be deactivated while they are the last active manager of an active store.");
            }
        }

        Instant now = clock.instant();
        if (repository.deactivateUser(userId, now) != 1) {
            throw problem(HttpStatus.CONFLICT, "ADMIN_USER_STATE_CHANGED",
                    "The user state changed before deactivation completed.");
        }
        repository.insertUserDeactivatedAudit(actor.userId(), userId, reason, now);
        return repository.findAdminUser(userId);
    }

    private SessionPrincipal requireMutationActor(Authentication authentication) {
        requireChainAdmin(authentication);
        repository.lockActiveChainAdminIds();
        // Read again after the lock in case a role was concurrently revoked.
        return requireChainAdmin(authentication);
    }

    private IdentityRepository.TargetUser lockUser(UUID id) {
        return repository.lockUser(id)
                .orElseThrow(() -> problem(HttpStatus.NOT_FOUND, "ADMIN_USER_NOT_FOUND", "The user does not exist."));
    }

    private void requireActiveTarget(IdentityRepository.TargetUser target) {
        if (!target.active()) {
            throw problem(HttpStatus.CONFLICT, "ADMIN_USER_ALREADY_INACTIVE", "The user is already inactive.");
        }
    }

    private String displayName(String value) {
        return AdminInputs.text(value, 120, "ADMIN_DISPLAY_NAME_INVALID", "Display name must contain 1 to 120 characters.");
    }

    private SessionPrincipal requireChainAdmin(Authentication authentication) {
        SessionPrincipal principal = requirePrincipal(authentication);
        if (!repository.isActiveChainAdmin(principal.userId())) {
            throw problem(HttpStatus.FORBIDDEN, "CHAIN_ADMIN_REQUIRED",
                    "An active chain administrator is required.");
        }
        return principal;
    }

    private SessionPrincipal requirePrincipal(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof SessionPrincipal principal)) {
            throw problem(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED", "Authentication is required.");
        }
        return principal;
    }

    private String normalizeReason(String value) {
        String normalized = value == null ? "" : value.trim();
        if (normalized.isEmpty() || normalized.length() > 500) {
            throw problem(HttpStatus.UNPROCESSABLE_ENTITY, "USER_DEACTIVATION_REASON_INVALID",
                    "A reason from 1 to 500 characters is required.");
        }
        return normalized;
    }

    private IdentityAdminException problem(HttpStatus status, String code, String detail) {
        return new IdentityAdminException(status, code, detail);
    }
}
