package vn.coopfood.kph.catalog;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.jooq.DSLContext;
import org.jooq.Record;
import org.springframework.stereotype.Repository;

import tools.jackson.databind.ObjectMapper;

@Repository
class CatalogPublishRepository {

    private static final String VERSION_COLUMNS = "id, source_batch_id, version_number, published_at";
    private static final String BATCH_ROWS = """
            WITH source AS (
                SELECT normalized_payload->>'supplierCode' AS supplier_code,
                       normalized_payload->>'supplierName' AS supplier_name,
                       normalized_payload->>'skuCode' AS sku_code,
                       normalized_payload->>'productName' AS product_name,
                       normalized_payload->>'barcode' AS barcode
                FROM catalog_import_rows
                WHERE batch_id = ? AND status = 'VALID'
            )
            """;

    private final DSLContext database;
    private final ObjectMapper objectMapper;

    CatalogPublishRepository(DSLContext database, ObjectMapper objectMapper) {
        this.database = database;
        this.objectMapper = objectMapper;
    }

    void lockPublications() {
        // Serializes the compare-and-swap even before a current version exists.
        database.execute("LOCK TABLE catalog_versions IN SHARE ROW EXCLUSIVE MODE");
    }

    Optional<CatalogImportStatus> batchStatus(UUID batchId) {
        return database.fetchOptional("SELECT status FROM catalog_import_batches WHERE id = ?", batchId)
                .map(row -> CatalogImportStatus.valueOf(row.get("status", String.class)));
    }

    Optional<Version> current() {
        return database.fetchOptional("SELECT " + VERSION_COLUMNS + """
                 FROM catalog_versions WHERE status = 'PUBLISHED' AND is_current
                """).map(this::mapVersion);
    }

    Optional<Version> versionForBatch(UUID batchId) {
        return database.fetchOptional("SELECT " + VERSION_COLUMNS
                + " FROM catalog_versions WHERE source_batch_id = ?", batchId).map(this::mapVersion);
    }

    List<CatalogRowValues> sourceRows(UUID batchId) {
        return database.fetch(BATCH_ROWS + "SELECT * FROM source", batchId).map(row -> new CatalogRowValues(
                row.get("supplier_code", String.class), row.get("supplier_name", String.class),
                row.get("barcode", String.class), row.get("sku_code", String.class),
                row.get("product_name", String.class)));
    }

    int countRemovedBarcodes(UUID batchId, UUID versionId) {
        return ((Number) database.fetchValue(BATCH_ROWS + """
                SELECT count(*) FROM product_barcodes b
                JOIN products p ON p.id = b.product_id AND p.catalog_version_id = b.catalog_version_id
                WHERE b.catalog_version_id = ? AND b.active AND p.active
                  AND NOT EXISTS (SELECT 1 FROM source WHERE source.barcode = b.barcode)
                """, batchId, versionId)).intValue();
    }

    Map<String, String> recordedChoices(UUID versionId) {
        return database.fetch("""
                SELECT p.sku_code, s.supplier_code FROM product_suppliers ps
                JOIN products p ON p.id = ps.product_id AND p.catalog_version_id = ps.catalog_version_id
                JOIN suppliers s ON s.id = ps.supplier_id AND s.catalog_version_id = ps.catalog_version_id
                WHERE ps.catalog_version_id = ? AND ps.is_primary
                  AND EXISTS (
                      SELECT 1 FROM product_suppliers other
                      WHERE other.product_id = ps.product_id AND NOT other.is_primary
                  )
                """, versionId).intoMap(row -> row.get("sku_code", String.class),
                        row -> row.get("supplier_code", String.class));
    }

    Version createVersion(UUID batchId, Instant now) {
        return mapVersion(database.fetchSingle("""
                INSERT INTO catalog_versions (id, source_batch_id, status, is_current, created_at, published_at)
                VALUES (?, ?, 'PUBLISHED', FALSE, ?, ?)
                RETURNING %s
                """.formatted(VERSION_COLUMNS),
                UUID.randomUUID(), batchId, Timestamp.from(now), Timestamp.from(now)));
    }

    void copyRows(Version version, Map<String, String> choices) {
        database.execute(BATCH_ROWS + """
                INSERT INTO suppliers (id, catalog_version_id, supplier_code, supplier_name)
                SELECT gen_random_uuid(), ?, supplier_code, supplier_name
                FROM source GROUP BY supplier_code, supplier_name
                """, version.batchId(), version.id());
        database.execute(BATCH_ROWS + """
                INSERT INTO products (id, catalog_version_id, sku_code, product_name)
                SELECT gen_random_uuid(), ?, sku_code, product_name
                FROM source GROUP BY sku_code, product_name
                """, version.batchId(), version.id());
        database.execute(BATCH_ROWS + """
                , choices AS (
                    SELECT key AS sku_code, value AS supplier_code FROM jsonb_each_text(CAST(? AS jsonb))
                ), pairs AS (
                    SELECT DISTINCT sku_code, supplier_code FROM source
                )
                INSERT INTO product_suppliers (product_id, supplier_id, catalog_version_id, is_primary)
                SELECT p.id, s.id, p.catalog_version_id, COALESCE(choices.supplier_code = pairs.supplier_code, TRUE)
                FROM pairs
                JOIN products p ON p.catalog_version_id = ? AND p.sku_code = pairs.sku_code
                JOIN suppliers s ON s.catalog_version_id = p.catalog_version_id AND s.supplier_code = pairs.supplier_code
                LEFT JOIN choices ON choices.sku_code = pairs.sku_code
                """, version.batchId(), objectMapper.writeValueAsString(choices), version.id());
        database.execute(BATCH_ROWS + """
                INSERT INTO product_barcodes (product_id, catalog_version_id, barcode)
                SELECT p.id, p.catalog_version_id, source.barcode FROM source
                JOIN products p ON p.catalog_version_id = ? AND p.sku_code = source.sku_code
                """, version.batchId(), version.id());
    }

    void markCurrent(Version version, UUID previousVersionId) {
        if (previousVersionId != null) {
            database.execute("UPDATE catalog_versions SET status = 'RETIRED', is_current = FALSE WHERE id = ?",
                    previousVersionId);
        }
        database.execute("UPDATE catalog_versions SET is_current = TRUE WHERE id = ?", version.id());
        Timestamp publishedAt = Timestamp.from(version.publishedAt());
        database.execute("""
                UPDATE catalog_import_batches SET status = 'PUBLISHED', updated_at = ?, published_at = ?
                WHERE id = ?
                """, publishedAt, publishedAt, version.batchId());
    }

    void insertAudit(UUID actorId, Version version, UUID previousVersionId, String reason,
            int skuCount, int barcodeCount, int supplierCount, int removedBarcodeCount) {
        database.execute("""
                INSERT INTO audit_events (id, actor_user_id, action, target_type, target_id, metadata, occurred_at)
                VALUES (?, ?, 'CATALOG_IMPORT_PUBLISHED', 'CATALOG_IMPORT_BATCH', ?,
                    jsonb_build_object(
                        'catalogVersionId', CAST(? AS uuid),
                        'versionNumber', CAST(? AS bigint),
                        'previousVersionId', CAST(? AS uuid),
                        'reason', CAST(? AS text),
                        'skuCount', CAST(? AS integer),
                        'barcodeCount', CAST(? AS integer),
                        'supplierCount', CAST(? AS integer),
                        'removedBarcodeCount', CAST(? AS integer)
                    ), ?)
                """, UUID.randomUUID(), actorId, version.batchId(), version.id(), version.number(),
                previousVersionId, reason, skuCount, barcodeCount, supplierCount, removedBarcodeCount,
                Timestamp.from(version.publishedAt()));
    }

    private Version mapVersion(Record row) {
        return new Version(row.get("id", UUID.class), row.get("source_batch_id", UUID.class),
                row.get("version_number", Long.class), CatalogImportRepository.toInstant(row.get("published_at")));
    }

    record Version(UUID id, UUID batchId, long number, Instant publishedAt) {
        CatalogPublishReceipt receipt(boolean replayed) {
            return new CatalogPublishReceipt(batchId, id, number, publishedAt, replayed);
        }
    }
}
