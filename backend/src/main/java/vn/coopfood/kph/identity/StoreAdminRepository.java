package vn.coopfood.kph.identity;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.jooq.DSLContext;
import org.jooq.Record;
import org.springframework.stereotype.Repository;

@Repository
class StoreAdminRepository {
    private static final String STORE_PROJECTION = """
            SELECT s.id, s.store_code, s.store_name, s.active,
                   r.id AS region_id, r.region_code, r.region_name, r.active AS region_active
            FROM stores s JOIN regions r ON r.id = s.region_id
            WHERE (? OR (r.active AND EXISTS (
                SELECT 1 FROM user_region_assignments a WHERE a.user_id = ? AND a.region_id = r.id AND a.active)))
            """;

    private final DSLContext database;

    StoreAdminRepository(DSLContext database) {
        this.database = database;
    }

    List<AdminStoreResponse> listStores(UUID actorId, boolean fullDirectory) {
        return database.fetch(STORE_PROJECTION + " ORDER BY s.store_code, s.id", fullDirectory, actorId).map(this::store);
    }

    Optional<AdminStoreResponse> findStore(UUID id, UUID actorId, boolean fullDirectory) {
        return database.fetchOptional(STORE_PROJECTION + " AND s.id = ?", fullDirectory, actorId, id).map(this::store);
    }

    List<AdminRegionResponse> listRegions(UUID actorId, boolean fullDirectory) {
        return database.fetch("""
                SELECT r.id, r.region_code, r.region_name, r.active
                FROM regions r
                WHERE (? OR (r.active AND EXISTS (
                    SELECT 1 FROM user_region_assignments a WHERE a.user_id = ? AND a.region_id = r.id AND a.active)))
                ORDER BY r.region_code, r.id
                """, fullDirectory, actorId).map(row -> new AdminRegionResponse(row.get("id", UUID.class),
                        row.get("region_code", String.class), row.get("region_name", String.class),
                        row.get("active", Boolean.class)));
    }

    void lockStore(UUID id) {
        database.fetch("SELECT id FROM stores WHERE id = ? FOR UPDATE", id);
    }

    boolean createStore(UUID id, UUID regionId, String code, String name, Instant now) {
        return database.execute("""
                INSERT INTO stores (id, region_id, store_code, store_name, active, created_at, updated_at)
                VALUES (?, ?, ?, ?, FALSE, ?, ?) ON CONFLICT (store_code) DO NOTHING
                """, id, regionId, code, name, Timestamp.from(now), Timestamp.from(now)) == 1;
    }

    void updateStore(UUID id, UUID regionId, String name, Instant now) {
        database.execute("UPDATE stores SET region_id = ?, store_name = ?, updated_at = ? WHERE id = ?",
                regionId, name, Timestamp.from(now), id);
    }

    void activateStore(UUID id, Instant now) {
        database.execute("UPDATE stores SET active = TRUE, updated_at = ? WHERE id = ?", Timestamp.from(now), id);
    }

    void audit(UUID actor, UUID id, String action, String reason, UUID previousRegion, UUID region, Instant now) {
        database.execute("""
                INSERT INTO audit_events (id, actor_user_id, action, target_type, target_id, store_id, metadata, occurred_at)
                VALUES (?, ?, ?, 'STORE', ?, ?, jsonb_strip_nulls(jsonb_build_object(
                    'reason', CAST(? AS text), 'previousRegionId', CAST(? AS text), 'regionId', CAST(? AS text))), ?)
                """, UUID.randomUUID(), actor, action, id, id, reason, previousRegion == null ? null : previousRegion.toString(),
                region.toString(), Timestamp.from(now));
    }

    private AdminStoreResponse store(Record row) {
        var region = new AdminRegionResponse(row.get("region_id", UUID.class), row.get("region_code", String.class),
                row.get("region_name", String.class), row.get("region_active", Boolean.class));
        return new AdminStoreResponse(row.get("id", UUID.class), row.get("store_code", String.class),
                row.get("store_name", String.class), row.get("active", Boolean.class), region);
    }
}
