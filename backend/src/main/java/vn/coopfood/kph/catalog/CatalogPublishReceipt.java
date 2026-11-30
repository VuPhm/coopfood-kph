package vn.coopfood.kph.catalog;

import java.time.Instant;
import java.util.UUID;

record CatalogPublishReceipt(
        UUID batchId,
        UUID catalogVersionId,
        long versionNumber,
        Instant publishedAt,
        boolean replayed) {
}
