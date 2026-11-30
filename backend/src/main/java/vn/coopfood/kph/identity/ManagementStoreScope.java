package vn.coopfood.kph.identity;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.jooq.DSLContext;
import org.jooq.Record;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Repository;

/** Checks the actor for each Admin Web workspace and preserves regional scope. */
@Repository
public class ManagementStoreScope {
    private final DSLContext database;

    ManagementStoreScope(DSLContext database) {
        this.database = database;
    }

    public SessionPrincipal requireActor(Authentication authentication) {
        return requireActor(authentication, false);
    }

    SessionPrincipal requireStoreDirectoryActor(Authentication authentication) {
        return requireActor(authentication, true);
    }

    private SessionPrincipal requireActor(Authentication authentication, boolean allowStoreAdmin) {
        if (authentication == null || !(authentication.getPrincipal() instanceof SessionPrincipal actor)) {
            throw new IdentityAdminException(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED", "Authentication is required.");
        }
        if (!hasCapability(actor, allowStoreAdmin)) {
            throw new IdentityAdminException(HttpStatus.FORBIDDEN, "MEMBERSHIP_ADMIN_REQUIRED", "Active chain or regional management scope is required.");
        }
        return actor;
    }

    private boolean hasCapability(SessionPrincipal actor, boolean allowStoreAdmin) {
        return Boolean.TRUE.equals(database.fetchValue("""
                SELECT EXISTS (
                    SELECT 1 FROM app_users u
                    WHERE u.id = ? AND u.active AND u.credential_version = ?
                    AND (EXISTS (SELECT 1 FROM user_roles ur
                                 WHERE ur.user_id = u.id
                                   AND (ur.role = 'CHAIN_ADMIN' OR (? AND ur.role = 'STORE_ADMIN')))
                        OR EXISTS (SELECT 1 FROM user_region_assignments a
                                   JOIN regions r ON r.id = a.region_id AND r.active
                                   WHERE a.user_id = u.id AND a.active))
                )
                """, actor.userId(), actor.credentialVersion(), allowStoreAdmin));
    }

    public static final String STORE_PROJECTION = """
            SELECT s.id, s.store_code, s.store_name, r.id AS region_id, r.region_code, r.region_name
            FROM stores s JOIN regions r ON r.id = s.region_id
            WHERE s.active AND r.active
            AND (EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = ? AND ur.role = 'CHAIN_ADMIN')
                 OR EXISTS (SELECT 1 FROM user_region_assignments a
                            WHERE a.user_id = ? AND a.region_id = r.id AND a.active))
            """;

    private static final String MEMBERSHIP_PROJECTION = STORE_PROJECTION.replace("s.active AND r.active", "r.active");

    List<MembershipStoreResponse> listStores(UUID actorId, boolean includeInactive) {
        String projection = includeInactive ? MEMBERSHIP_PROJECTION : STORE_PROJECTION;
        return database.fetch(projection + " ORDER BY r.region_code, s.store_code, s.id",
                actorId, actorId).map(this::store);
    }

    public Optional<MembershipStoreResponse> findStore(UUID actorId, UUID storeId) {
        return database.fetchOptional(STORE_PROJECTION + " AND s.id = ?", actorId, actorId, storeId)
                .map(this::store);
    }

    Optional<MembershipStoreResponse> findMembershipStore(UUID actorId, UUID storeId) {
        return database.fetchOptional(MEMBERSHIP_PROJECTION + " AND s.id = ?", actorId, actorId, storeId)
                .map(this::store);
    }

    private MembershipStoreResponse store(Record row) {
        return new MembershipStoreResponse(row.get("id", UUID.class), row.get("store_code", String.class),
                row.get("store_name", String.class), row.get("region_id", UUID.class),
                row.get("region_code", String.class), row.get("region_name", String.class));
    }
}
