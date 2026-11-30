package vn.coopfood.kph.identity;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;

import org.jooq.DSLContext;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;

final class AdminOperatorService {
    private static final Pattern USERNAME = Pattern.compile("[a-z0-9][a-z0-9._-]{2,63}");
    private static final String CHAIN_ADMIN_AUDIT = """
            e.target_type = 'USER' AND (
                e.action IN ('ADMIN_BOOTSTRAPPED', 'ADMIN_RECOVERED')
                OR (e.action IN ('GLOBAL_ROLE_GRANTED', 'GLOBAL_ROLE_REVOKED')
                    AND e.metadata ->> 'role' = 'CHAIN_ADMIN')
            )
            """;

    private final DSLContext database;
    private final PasswordPolicy policy;
    private final PasswordEncoder encoder;
    private final Clock clock;

    AdminOperatorService(DSLContext database, PasswordPolicy policy, PasswordEncoder encoder, Clock clock) {
        this.database = database;
        this.policy = policy;
        this.encoder = encoder;
        this.clock = clock;
    }

    void bootstrap(String rawUsername, String rawDisplayName, String password) {
        String username = username(rawUsername);
        String displayName = AdminInputs.text(rawDisplayName, 120, "ADMIN_DISPLAY_NAME_INVALID",
                "Display name must contain 1 to 120 characters.");
        String hash = encode(password, username);
        database.transaction(configuration -> {
            DSLContext transaction = configuration.dsl();
            lockIdentity(transaction);
            if (hasChainAdminHistory(transaction)) {
                throw problem("ADMIN_BOOTSTRAP_ALREADY_PERFORMED", "The database has chain administrator history.");
            }

            Instant now = clock.instant();
            UUID target = UUID.randomUUID();
            IdentityRepository repository = new IdentityRepository(transaction);
            if (!repository.createUser(target, username, displayName, hash, now)) {
                throw problem("ADMIN_USERNAME_TAKEN", "The bootstrap username is already in use.");
            }
            repository.setGlobalRole(target, GlobalRole.CHAIN_ADMIN, true);
            audit(transaction, target, "ADMIN_BOOTSTRAPPED", now);
        });
    }

    void recover(String rawUsername, String password) {
        String username = username(rawUsername);
        String hash = encode(password, username);
        database.transaction(configuration -> {
            DSLContext transaction = configuration.dsl();
            lockIdentity(transaction);
            if (Boolean.TRUE.equals(transaction.fetchValue("""
                    SELECT EXISTS (
                        SELECT 1 FROM app_users u JOIN user_roles r ON r.user_id = u.id
                        WHERE u.active AND r.role = 'CHAIN_ADMIN'
                    )
                    """))) {
                throw problem("ADMIN_RECOVERY_ACTIVE_ADMIN_EXISTS", "A chain administrator is active.");
            }

            UUID target = transaction.fetchOptional("""
                    SELECT u.id FROM app_users u
                    WHERE u.username = ?
                    AND (
                        EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role = 'CHAIN_ADMIN')
                        OR EXISTS (SELECT 1 FROM audit_events e WHERE e.target_id = u.id AND
                    """ + CHAIN_ADMIN_AUDIT + "))", username)
                    .map(row -> row.get("id", UUID.class))
                    .orElseThrow(() -> problem("ADMIN_RECOVERY_TARGET_NOT_FOUND",
                            "The recovery target has no chain administrator history."));

            Instant now = clock.instant();
            IdentityRepository repository = new IdentityRepository(transaction);
            repository.reactivateUser(target, now);
            repository.resetPassword(target, hash, now);
            repository.setGlobalRole(target, GlobalRole.CHAIN_ADMIN, true);
            audit(transaction, target, "ADMIN_RECOVERED", now);
        });
    }

    private static void lockIdentity(DSLContext transaction) {
        // Match Admin HTTP's user-before-role ordering. The user table lock also
        // serializes first bootstrap when the database has no administrator rows.
        transaction.execute("LOCK TABLE app_users IN EXCLUSIVE MODE");
        transaction.execute("LOCK TABLE user_roles IN SHARE ROW EXCLUSIVE MODE");
    }

    private static boolean hasChainAdminHistory(DSLContext transaction) {
        return Boolean.TRUE.equals(transaction.fetchValue("""
                SELECT EXISTS (SELECT 1 FROM user_roles WHERE role = 'CHAIN_ADMIN')
                    OR EXISTS (SELECT 1 FROM audit_events e WHERE
                """ + CHAIN_ADMIN_AUDIT + ")"));
    }

    private static void audit(DSLContext transaction, UUID target, String action, Instant now) {
        transaction.execute("""
                INSERT INTO audit_events (id, actor_user_id, action, target_type, target_id, metadata, occurred_at)
                VALUES (?, NULL, ?, 'USER', ?, jsonb_build_object('source', 'operator', 'role', 'CHAIN_ADMIN'), ?)
                """, UUID.randomUUID(), action, target, Timestamp.from(now));
    }

    private static String username(String value) {
        String username = AdminInputs.text(value, 64, "ADMIN_USERNAME_INVALID", "Username is invalid.")
                .toLowerCase(Locale.ROOT);
        if (!USERNAME.matcher(username).matches()) {
            throw new IdentityAdminException(HttpStatus.UNPROCESSABLE_ENTITY, "ADMIN_USERNAME_INVALID",
                    "Username is invalid.");
        }
        return username;
    }

    private String encode(String password, String username) {
        policy.validate(password, username);
        return encoder.encode(password);
    }

    private static IdentityAdminException problem(String code, String message) {
        return new IdentityAdminException(HttpStatus.CONFLICT, code, message);
    }
}
