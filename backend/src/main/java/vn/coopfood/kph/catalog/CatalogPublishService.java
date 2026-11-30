package vn.coopfood.kph.catalog;

import java.time.Clock;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import vn.coopfood.kph.catalog.CatalogPublishPreview.PrimarySupplierChoice;
import vn.coopfood.kph.catalog.CatalogPublishPreview.Supplier;
import vn.coopfood.kph.catalog.CatalogPublishRepository.Version;
import vn.coopfood.kph.foundation.web.ApiProblemException;
import vn.coopfood.kph.identity.SessionPrincipal;

@Service
class CatalogPublishService {

    private final CatalogImportService imports;
    private final CatalogPublishRepository repository;
    private final Clock clock;

    CatalogPublishService(CatalogImportService imports, CatalogPublishRepository repository, Clock clock) {
        this.imports = imports;
        this.repository = repository;
        this.clock = clock;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    CatalogPublishPreview preview(UUID batchId, Authentication authentication) {
        imports.requireCatalogAdmin(authentication);
        requireValidated(batchStatus(batchId));
        Version current = repository.current().orElse(null);
        BatchContents contents = batchContents(batchId);
        return new CatalogPublishPreview(current == null ? null : current.id(),
                current == null ? null : current.number(), contents.skuCount(), contents.barcodeCount(),
                contents.supplierCount(), countRemovedBarcodes(batchId, current), contents.choices());
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    CatalogPublishReceipt publish(UUID batchId, CatalogPublishRequest request, Authentication authentication) {
        imports.requireCatalogAdmin(authentication);
        String reason = normalizeReason(request.reason());
        Map<String, String> selections = selections(request.primarySuppliers());
        repository.lockPublications();
        SessionPrincipal actor = imports.requireCatalogAdmin(authentication);

        CatalogImportStatus status = batchStatus(batchId);
        if (status == CatalogImportStatus.PUBLISHED) {
            Version version = repository.versionForBatch(batchId).orElseThrow();
            if (!selections.equals(repository.recordedChoices(version.id()))) {
                throw new ApiProblemException(HttpStatus.CONFLICT, "CATALOG_PUBLISH_MAPPING_CHANGED",
                        "The submitted primary suppliers differ from those already published for this batch.");
            }
            return version.receipt(true);
        }

        requireValidated(status);
        Version current = repository.current().orElse(null);
        UUID currentId = current == null ? null : current.id();
        if (!Objects.equals(request.expectedCurrentVersionId(), currentId)) {
            throw new ApiProblemException(HttpStatus.CONFLICT, "CATALOG_CURRENT_CHANGED",
                    "The current catalog has changed. Refresh the publication preview and confirm again.");
        }

        BatchContents contents = batchContents(batchId);
        validateSelections(selections, contents.choices());
        int removedBarcodes = countRemovedBarcodes(batchId, current);
        Version version = repository.createVersion(batchId, clock.instant());
        repository.copyRows(version, selections);
        repository.markCurrent(version, currentId);
        repository.insertAudit(actor.userId(), version, currentId, reason, contents.skuCount(),
                contents.barcodeCount(), contents.supplierCount(), removedBarcodes);
        return version.receipt(false);
    }

    private CatalogImportStatus batchStatus(UUID batchId) {
        return repository.batchStatus(batchId).orElseThrow(() ->
                new ApiProblemException(HttpStatus.NOT_FOUND, "CATALOG_IMPORT_NOT_FOUND",
                        "The catalog import batch does not exist."));
    }

    private void requireValidated(CatalogImportStatus status) {
        if (status != CatalogImportStatus.VALIDATED) {
            throw new ApiProblemException(HttpStatus.CONFLICT, "CATALOG_IMPORT_NOT_VALIDATED",
                    "Only a validated catalog import batch can be published.");
        }
    }

    private int countRemovedBarcodes(UUID batchId, Version current) {
        return current == null ? 0 : repository.countRemovedBarcodes(batchId, current.id());
    }

    private BatchContents batchContents(UUID batchId) {
        List<CatalogRowValues> rows = repository.sourceRows(batchId);
        if (rows.isEmpty() || rows.stream().anyMatch(row -> !CatalogService.isValidBarcode(row.barcode()))) {
            throw new ApiProblemException(HttpStatus.CONFLICT, "CATALOG_IMPORT_NOT_VALIDATED",
                    "A publishable catalog needs at least one barcode and every barcode must be supported by lookup.");
        }

        Map<String, Sku> skus = new TreeMap<>();
        Map<String, String> suppliers = new HashMap<>();
        for (CatalogRowValues row : rows) {
            Sku sku = skus.computeIfAbsent(row.skuCode(), code -> new Sku(row.productName(), new TreeMap<>()));
            sku.suppliers().put(row.supplierCode(), row.supplierName());
            suppliers.put(row.supplierCode(), row.supplierName());
        }
        List<PrimarySupplierChoice> choices = skus.entrySet().stream()
                .filter(entry -> entry.getValue().suppliers().size() > 1)
                .map(entry -> new PrimarySupplierChoice(entry.getKey(), entry.getValue().name(),
                        entry.getValue().suppliers().entrySet().stream()
                                .map(supplier -> new Supplier(supplier.getKey(), supplier.getValue()))
                                .toList()))
                .toList();
        return new BatchContents(skus.size(), rows.size(), suppliers.size(), choices);
    }

    private Map<String, String> selections(List<CatalogPublishRequest.PrimarySupplier> primarySuppliers) {
        Map<String, String> selections = new HashMap<>();
        for (CatalogPublishRequest.PrimarySupplier supplier : primarySuppliers) {
            if (selections.putIfAbsent(supplier.skuCode(), supplier.supplierCode()) != null) {
                throw invalidSelection("A SKU can have only one primary supplier selection.");
            }
        }
        return selections;
    }

    private void validateSelections(Map<String, String> selections, List<PrimarySupplierChoice> choices) {
        if (selections.size() != choices.size()) {
            throw invalidSelection("Select exactly one primary supplier for each SKU with multiple suppliers.");
        }
        for (PrimarySupplierChoice choice : choices) {
            String selected = selections.get(choice.skuCode());
            if (choice.suppliers().stream().noneMatch(supplier -> supplier.code().equals(selected))) {
                throw invalidSelection("Select a primary supplier from the suppliers listed for each SKU.");
            }
        }
    }

    private ApiProblemException invalidSelection(String detail) {
        return new ApiProblemException(HttpStatus.UNPROCESSABLE_ENTITY, "CATALOG_PUBLISH_SELECTION_INVALID", detail);
    }

    private String normalizeReason(String reason) {
        String normalized = reason.strip();
        if (normalized.isEmpty() || normalized.codePointCount(0, normalized.length()) > 500
                || normalized.indexOf(0) >= 0) {
            throw new ApiProblemException(HttpStatus.UNPROCESSABLE_ENTITY, "CATALOG_PUBLISH_REASON_INVALID",
                    "Provide a reason with between 1 and 500 characters.");
        }
        return normalized;
    }

    private record Sku(String name, Map<String, String> suppliers) {
    }

    private record BatchContents(int skuCount, int barcodeCount, int supplierCount, List<PrimarySupplierChoice> choices) {
    }
}
