package vn.coopfood.kph.identity;

import static org.jooq.impl.DSL.field;
import static org.jooq.impl.DSL.name;
import static org.jooq.impl.DSL.table;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.jooq.DSLContext;
import org.jooq.Field;
import org.springframework.stereotype.Repository;

@Repository
class IdentityRepository {

    private static final Field<UUID> USER_ID = field(name("u", "id"), UUID.class);
    private static final Field<String> USERNAME = field(name("u", "username"), String.class);
    private static final Field<String> PASSWORD_HASH = field(name("u", "password_hash"), String.class);
    private static final Field<String> DISPLAY_NAME = field(name("u", "display_name"), String.class);
    private static final Field<Long> CREDENTIAL_VERSION = field(name("u", "credential_version"), Long.class);

    private static final Field<Boolean> PASSWORD_CHANGE_REQUIRED =
            field(name("u", "password_change_required"), Boolean.class);

    private final DSLContext database;

    IdentityRepository(DSLContext database) {
        this.database = database;
    }

    Optional<UserCredentials> findActiveCredentials(String username) {
        return database.select(USER_ID, PASSWORD_HASH, CREDENTIAL_VERSION, PASSWORD_CHANGE_REQUIRED)
                .from(table(name("app_users")).as("u"))
                .where(USERNAME.eq(username).and(field(name("u", "active"), Boolean.class).isTrue()))
                .fetchOptional(record -> new UserCredentials(
                        record.get(USER_ID), record.get(PASSWORD_HASH), record.get(CREDENTIAL_VERSION),
                        record.get(PASSWORD_CHANGE_REQUIRED)));
    }

    Optional<UserCredentials> lockActiveCredentials(UUID userId) {
        return database.select(USER_ID, PASSWORD_HASH, CREDENTIAL_VERSION, PASSWORD_CHANGE_REQUIRED)
                .from(table(name("app_users")).as("u"))
                .where(USER_ID.eq(userId).and(field(name("u", "active"), Boolean.class).isTrue()))
                .forUpdate()
                .fetchOptional(record -> new UserCredentials(
                        record.get(USER_ID), record.get(PASSWORD_HASH), record.get(CREDENTIAL_VERSION),
                        record.get(PASSWORD_CHANGE_REQUIRED)));
    }

    Optional<CredentialState> findActiveCredentialState(UUID userId) {
        return database.select(CREDENTIAL_VERSION, PASSWORD_CHANGE_REQUIRED)
                .from(table(name("app_users")).as("u"))
                .where(USER_ID.eq(userId).and(field(name("u", "active"), Boolean.class).isTrue()))
                .fetchOptional(row -> new CredentialState(row.value1(), row.value2()));
    }

    void updatePassword(
            UUID userId,
            long expectedVersion,
            String passwordHash,
            long nextVersion,
            Instant now) {
        int updated = database.execute("""
                UPDATE app_users
                SET password_hash = ?, credential_version = ?, password_change_required = FALSE, updated_at = ?
                WHERE id = ? AND active = TRUE AND credential_version = ?
                """, passwordHash, nextVersion, Timestamp.from(now), userId, expectedVersion);
        if (updated != 1) {
            throw new IllegalStateException("Credential changed concurrently.");
        }
    }

    void insertCredentialChangedAudit(UUID actorId, long credentialVersion, Instant now) {
        database.execute("""
                INSERT INTO audit_events (
                    id, actor_user_id, action, target_type, target_id, metadata, occurred_at)
                VALUES (?, ?, 'CREDENTIAL_CHANGED', 'USER', ?,
                    jsonb_build_object('credentialVersion', ?), ?)
                """, UUID.randomUUID(), actorId, actorId, credentialVersion, Timestamp.from(now));
    }

    Optional<SessionUser> findActiveUser(UUID userId) {
        var user = database.select(USER_ID, USERNAME, DISPLAY_NAME)
                .from(table(name("app_users")).as("u"))
                .where(USER_ID.eq(userId).and(field(name("u", "active"), Boolean.class).isTrue()))
                .fetchOptional();
        if (user.isEmpty()) {
            return Optional.empty();
        }

        Set<GlobalRole> globalRoles = new LinkedHashSet<>(database
                .select(field(name("ur", "role"), String.class))
                .from(table(name("user_roles")).as("ur"))
                .where(field(name("ur", "user_id"), UUID.class).eq(userId))
                .orderBy(field(name("ur", "role"), String.class))
                .fetch(record -> GlobalRole.valueOf(record.value1())));

        List<StoreContext> stores = database
                .select(
                        field(name("s", "id"), UUID.class),
                        field(name("s", "store_code"), String.class),
                        field(name("s", "store_name"), String.class),
                        field(name("sm", "role"), String.class))
                .from(table(name("store_memberships")).as("sm"))
                .join(table(name("stores")).as("s"))
                .on(field(name("s", "id"), UUID.class).eq(field(name("sm", "store_id"), UUID.class)))
                .join(table(name("regions")).as("r"))
                .on(field(name("r", "id"), UUID.class).eq(field(name("s", "region_id"), UUID.class)))
                .where(field(name("sm", "user_id"), UUID.class).eq(userId)
                        .and(field(name("sm", "active"), Boolean.class).isTrue())
                        .and(field(name("s", "active"), Boolean.class).isTrue())
                        .and(field(name("r", "active"), Boolean.class).isTrue()))
                .orderBy(field(name("s", "store_code"), String.class), field(name("s", "id"), UUID.class))
                .fetch(record -> new StoreContext(
                        record.value1(),
                        record.value2(),
                        record.value3(),
                        StoreRole.valueOf(record.value4())));

        var row = user.orElseThrow();
        return Optional.of(new SessionUser(
                row.get(USER_ID),
                row.get(USERNAME),
                row.get(DISPLAY_NAME),
                globalRoles,
                stores));
    }

    boolean isActiveChainAdmin(UUID userId) {
        return Boolean.TRUE.equals(database.fetchValue("""
                SELECT EXISTS (
                    SELECT 1
                    FROM app_users u
                    JOIN user_roles ur ON ur.user_id = u.id
                    WHERE u.id = ? AND u.active AND ur.role = 'CHAIN_ADMIN'
                )
                """, userId));
    }

    boolean canManageAllStoreProfiles(UUID userId) {
        return Boolean.TRUE.equals(database.fetchValue("""
                SELECT EXISTS (
                    SELECT 1 FROM app_users u
                    JOIN user_roles ur ON ur.user_id = u.id
                    WHERE u.id = ? AND u.active AND ur.role IN ('CHAIN_ADMIN', 'STORE_ADMIN')
                )
                """, userId));
    }

    List<AdminUserResponse> listAdminUsers() {
        Map<UUID, AdminUserBuilder> users = new LinkedHashMap<>();
        database.fetch("""
                SELECT u.id, u.username, u.display_name, u.active, ur.role
                FROM app_users u
                LEFT JOIN user_roles ur ON ur.user_id = u.id
                ORDER BY u.username, u.id, ur.role
                """).forEach(row -> {
            UUID id = row.get("id", UUID.class);
            AdminUserBuilder builder = users.computeIfAbsent(id, ignored -> new AdminUserBuilder(
                    id,
                    row.get("username", String.class),
                    row.get("display_name", String.class),
                    Boolean.TRUE.equals(row.get("active", Boolean.class))));
            String role = row.get("role", String.class);
            if (role != null) builder.globalRoles().add(GlobalRole.valueOf(role));
        });
        return users.values().stream().map(AdminUserBuilder::response).toList();
    }

    boolean createUser(UUID userId, String username, String displayName, String hash, Instant now) {
        return database.execute("""
                INSERT INTO app_users (
                    id, username, display_name, password_hash, active, password_change_required, created_at, updated_at)
                VALUES (?, ?, ?, ?, TRUE, TRUE, ?, ?)
                ON CONFLICT (username) DO NOTHING
                """, userId, username, displayName, hash, Timestamp.from(now), Timestamp.from(now)) == 1;
    }

    void updateDisplayName(UUID userId, String displayName, Instant now) {
        database.execute("UPDATE app_users SET display_name = ?, updated_at = ? WHERE id = ?",
                displayName, Timestamp.from(now), userId);
    }

    void reactivateUser(UUID userId, Instant now) {
        database.execute("UPDATE app_users SET active = TRUE, updated_at = ? WHERE id = ?",
                Timestamp.from(now), userId);
    }

    void resetPassword(UUID userId, String hash, Instant now) {
        database.execute("""
                UPDATE app_users
                   SET password_hash = ?, password_change_required = TRUE,
                       credential_version = credential_version + 1, updated_at = ?
                 WHERE id = ?
                """, hash, Timestamp.from(now), userId);
    }

    boolean setGlobalRole(UUID userId, GlobalRole role, boolean active) {
        if (active) {
            return database.execute("INSERT INTO user_roles (user_id, role) VALUES (?, ?) ON CONFLICT DO NOTHING",
                    userId, role.name()) == 1;
        }
        return database.execute("DELETE FROM user_roles WHERE user_id = ? AND role = ?", userId, role.name()) == 1;
    }

    List<AdminRegionAssignmentResponse> listRegionAssignments(UUID userId) {
        return database.fetch("""
                SELECT r.id, r.region_code, r.region_name, r.active AS region_active, a.active
                FROM user_region_assignments a JOIN regions r ON r.id = a.region_id
                WHERE a.user_id = ? ORDER BY r.region_code, r.id
                """, userId).map(row -> new AdminRegionAssignmentResponse(
                        row.get("id", UUID.class), row.get("region_code", String.class), row.get("region_name", String.class),
                        row.get("region_active", Boolean.class), row.get("active", Boolean.class)));
    }

    Optional<Boolean> lockRegionActive(UUID regionId) {
        return database.fetchOptional("SELECT active FROM regions WHERE id = ? FOR SHARE", regionId)
                .map(row -> row.get("active", Boolean.class));
    }

    boolean setRegionAssignment(UUID userId, UUID regionId, boolean active, Instant now) {
        if (active) {
            return database.execute("""
                    INSERT INTO user_region_assignments (user_id, region_id, active, created_at, updated_at)
                    VALUES (?, ?, TRUE, ?, ?)
                    ON CONFLICT (user_id, region_id) DO UPDATE SET active = TRUE, updated_at = EXCLUDED.updated_at
                    WHERE NOT user_region_assignments.active
                    """, userId, regionId, Timestamp.from(now), Timestamp.from(now)) == 1;
        }
        return database.execute("""
                UPDATE user_region_assignments SET active = FALSE, updated_at = ?
                WHERE user_id = ? AND region_id = ? AND active
                """, Timestamp.from(now), userId, regionId) == 1;
    }

    void auditUser(UUID actorId, UUID targetId, String action, String reason, String field,
            String role, UUID regionId, Boolean previousActive, Boolean newActive, Instant now) {
        database.execute("""
                INSERT INTO audit_events (id, actor_user_id, action, target_type, target_id, metadata, occurred_at)
                VALUES (?, ?, ?, 'USER', ?, jsonb_strip_nulls(jsonb_build_object(
                    'reason', CAST(? AS text), 'field', CAST(? AS text), 'role', CAST(? AS text),
                    'regionId', CAST(? AS text), 'previousActive', CAST(? AS boolean), 'newActive', CAST(? AS boolean))), ?)
                """, UUID.randomUUID(), actorId, action, targetId, reason, field, role,
                regionId == null ? null : regionId.toString(), previousActive, newActive, Timestamp.from(now));
    }

    List<UUID> lockActiveChainAdminIds() {
        return database.fetch("""
                SELECT u.id
                FROM app_users u
                JOIN user_roles ur ON ur.user_id = u.id AND ur.role = 'CHAIN_ADMIN'
                WHERE u.active
                ORDER BY u.id
                FOR NO KEY UPDATE OF u
                """).getValues("id", UUID.class);
    }

    Optional<TargetUser> lockUser(UUID userId) {
        return database.fetchOptional("""
                SELECT id, username, display_name, active
                FROM app_users
                WHERE id = ?
                FOR NO KEY UPDATE
                """, userId).map(row -> new TargetUser(
                        row.get("id", UUID.class),
                        row.get("username", String.class),
                        row.get("display_name", String.class),
                        Boolean.TRUE.equals(row.get("active", Boolean.class))));
    }

    List<ManagedStore> lockStoresManagedBy(UUID userId) {
        return database.fetch("""
                SELECT s.id, s.active
                FROM stores s
                JOIN store_memberships sm
                  ON sm.store_id = s.id
                 AND sm.user_id = ?
                 AND sm.active
                 AND sm.role = 'STORE_MANAGER'
                ORDER BY s.id
                FOR UPDATE OF s, sm
                """, userId).map(row -> new ManagedStore(row.get("id", UUID.class), row.get("active", Boolean.class)));
    }

    // Caller owns the store row lock. Do not lock other manager users here:
    // concurrent mutations lock their own target user before waiting on the store.
    List<UUID> activeStoreManagerIds(UUID storeId) {
        return database.fetch("""
                SELECT sm.user_id
                FROM store_memberships sm
                JOIN app_users u ON u.id = sm.user_id AND u.active
                WHERE sm.store_id = ?
                  AND sm.active
                  AND sm.role = 'STORE_MANAGER'
                ORDER BY sm.user_id
                """, storeId).getValues("user_id", UUID.class);
    }

    AdminUserResponse findAdminUser(UUID userId) {
        return listAdminUsers().stream()
                .filter(user -> user.id().equals(userId))
                .findFirst()
                .orElseThrow(() -> new IdentityAdminException(org.springframework.http.HttpStatus.NOT_FOUND,
                        "ADMIN_USER_NOT_FOUND", "The user does not exist."));
    }

    int deactivateUser(UUID userId, java.time.Instant now) {
        return database.execute(
                "UPDATE app_users SET active = FALSE, credential_version = credential_version + 1, updated_at = ? WHERE id = ? AND active",
                java.sql.Timestamp.from(now), userId);
    }

    void insertUserDeactivatedAudit(UUID actorId, UUID targetId, String reason, java.time.Instant now) {
        database.execute("""
                INSERT INTO audit_events
                    (id, actor_user_id, action, target_type, target_id, metadata, occurred_at)
                VALUES (?, ?, 'USER_DEACTIVATED', 'USER', ?,
                    jsonb_build_object(
                        'reason', ?,
                        'previousActive', true,
                        'newActive', false), ?)
                """, UUID.randomUUID(), actorId, targetId, reason, java.sql.Timestamp.from(now));
    }

    private record AdminUserBuilder(
            UUID id,
            String username,
            String displayName,
            boolean active,
            Set<GlobalRole> globalRoles) {

        AdminUserBuilder(UUID id, String username, String displayName, boolean active) {
            this(id, username, displayName, active, new LinkedHashSet<>());
        }

        AdminUserResponse response() {
            return new AdminUserResponse(id, username, displayName, active, globalRoles);
        }
    }

    record TargetUser(UUID id, String username, String displayName, boolean active) {
    }

    record ManagedStore(UUID id, boolean active) {
    }

    record CredentialState(long version, boolean passwordChangeRequired) {
    }

    record UserCredentials(UUID userId, String passwordHash, long credentialVersion, boolean passwordChangeRequired) {
    }
}
