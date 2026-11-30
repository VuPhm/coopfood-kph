package vn.coopfood.kph.identity;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class StoreAdminService {
    private final StoreAdminRepository repository;
    private final IdentityRepository identity;
    private final ManagementStoreScope management;
    private final Clock clock;

    StoreAdminService(StoreAdminRepository repository, IdentityRepository identity,
            ManagementStoreScope management, Clock clock) {
        this.repository = repository;
        this.identity = identity;
        this.management = management;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    List<AdminStoreResponse> stores(Authentication authentication) {
        UUID actor = management.requireStoreDirectoryActor(authentication).userId();
        return repository.listStores(actor, identity.canManageAllStoreProfiles(actor));
    }

    @Transactional(readOnly = true)
    List<AdminRegionResponse> regions(Authentication authentication) {
        UUID actor = management.requireStoreDirectoryActor(authentication).userId();
        return repository.listRegions(actor, identity.canManageAllStoreProfiles(actor));
    }

    @Transactional
    AdminStoreResponse create(StoreAdminController.Create request, Authentication authentication) {
        UUID actor = management.requireStoreDirectoryActor(authentication).userId();
        if (!identity.canManageAllStoreProfiles(actor)) {
            throw problem(HttpStatus.FORBIDDEN, "STORE_PROFILE_ADMIN_REQUIRED",
                    "Full control or the store profile role is required.");
        }
        String code = AdminInputs.text(request.code(), 32, "ADMIN_STORE_CODE_INVALID", "Store code must contain 1 to 32 characters.");
        String name = name(request.name());
        String reason = AdminInputs.reason(request.reason());
        requireActiveRegion(request.regionId());
        UUID id = UUID.randomUUID();
        Instant now = clock.instant();
        if (!repository.createStore(id, request.regionId(), code, name, now)) {
            throw problem(HttpStatus.CONFLICT, "ADMIN_STORE_CODE_TAKEN", "The store code is already used.");
        }
        repository.audit(actor, id, "STORE_CREATED", reason, null, request.regionId(), now);
        return authorizedStore(id, actor, true);
    }

    @Transactional
    AdminStoreResponse update(UUID id, StoreAdminController.Update request, Authentication authentication) {
        UUID actor = management.requireStoreDirectoryActor(authentication).userId();
        String name = name(request.name());
        String reason = AdminInputs.reason(request.reason());
        authorizedStore(id, actor, identity.canManageAllStoreProfiles(actor));
        repository.lockStore(id);
        management.requireStoreDirectoryActor(authentication);
        boolean allStores = identity.canManageAllStoreProfiles(actor);
        AdminStoreResponse previous = authorizedStore(id, actor, allStores);
        UUID oldRegion = previous.region().id();
        UUID region = request.regionId() == null ? oldRegion : request.regionId();
        boolean moving = !oldRegion.equals(region);
        if (moving) {
            requireChain(identity.isActiveChainAdmin(actor));
            requireActiveRegion(region);
        }
        boolean renaming = !name.equals(previous.name());
        if (moving || renaming) {
            Instant now = clock.instant();
            repository.updateStore(id, region, name, now);
            if (moving) repository.audit(actor, id, "STORE_REGION_CHANGED", reason, oldRegion, region, now);
            if (renaming) repository.audit(actor, id, "STORE_UPDATED", reason, null, region, now);
        }
        return authorizedStore(id, actor, allStores);
    }

    @Transactional
    AdminStoreResponse activate(UUID id, AdminUserRequests.Reason request, Authentication authentication) {
        UUID actor = management.requireStoreDirectoryActor(authentication).userId();
        String reason = AdminInputs.reason(request.reason());
        authorizedStore(id, actor, identity.canManageAllStoreProfiles(actor));
        repository.lockStore(id);
        management.requireStoreDirectoryActor(authentication);
        boolean allStores = identity.canManageAllStoreProfiles(actor);
        AdminStoreResponse store = authorizedStore(id, actor, allStores);
        if (store.active()) {
            throw problem(HttpStatus.CONFLICT, "ADMIN_STORE_ALREADY_ACTIVE", "The store is already active.");
        }
        requireActiveRegion(store.region().id());
        if (identity.activeStoreManagerIds(id).isEmpty()) {
            throw problem(HttpStatus.CONFLICT, "LAST_STORE_MANAGER_REQUIRED", "The store needs an active store manager.");
        }
        Instant now = clock.instant();
        repository.activateStore(id, now);
        repository.audit(actor, id, "STORE_REACTIVATED", reason, null, store.region().id(), now);
        return authorizedStore(id, actor, allStores);
    }

    private AdminStoreResponse authorizedStore(UUID id, UUID actor, boolean allStores) {
        return repository.findStore(id, actor, allStores).orElseThrow(() ->
                problem(allStores ? HttpStatus.NOT_FOUND : HttpStatus.FORBIDDEN,
                        allStores ? "ADMIN_STORE_NOT_FOUND" : "ADMIN_STORE_SCOPE_DENIED",
                        allStores ? "The store does not exist." : "The store is outside active management scope."));
    }

    private void requireActiveRegion(UUID id) {
        boolean active = identity.lockRegionActive(id).orElseThrow(() ->
                problem(HttpStatus.NOT_FOUND, "ADMIN_REGION_NOT_FOUND", "The region does not exist."));
        if (!active) throw problem(HttpStatus.CONFLICT, "ADMIN_REGION_INACTIVE", "The region is inactive.");
    }

    private void requireChain(boolean chain) {
        if (!chain) throw problem(HttpStatus.FORBIDDEN, "CHAIN_ADMIN_REQUIRED", "An active chain administrator is required.");
    }

    private String name(String value) {
        return AdminInputs.text(value, 160, "ADMIN_STORE_NAME_INVALID", "Store name must contain 1 to 160 characters.");
    }

    private IdentityAdminException problem(HttpStatus status, String code, String detail) {
        return new IdentityAdminException(status, code, detail);
    }
}
