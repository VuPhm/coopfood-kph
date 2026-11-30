package vn.coopfood.kph.catalog;

import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonProperty;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

record CatalogPublishRequest(
        @JsonProperty(required = true) UUID expectedCurrentVersionId,
        @NotNull @Size(max = CatalogCsvParser.MAX_ROWS) List<@NotNull @Valid PrimarySupplier> primarySuppliers,
        @NotNull String reason) {

    record PrimarySupplier(@NotNull String skuCode, @NotNull String supplierCode) {
    }
}
