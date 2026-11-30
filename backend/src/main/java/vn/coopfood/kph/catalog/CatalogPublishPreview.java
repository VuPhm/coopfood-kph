package vn.coopfood.kph.catalog;

import java.util.List;
import java.util.UUID;

record CatalogPublishPreview(
        UUID currentVersionId,
        Long currentVersionNumber,
        int skuCount,
        int barcodeCount,
        int supplierCount,
        int removedBarcodeCount,
        List<PrimarySupplierChoice> choices) {

    record PrimarySupplierChoice(String skuCode, String productName, List<Supplier> suppliers) {
    }

    record Supplier(String code, String name) {
    }
}
