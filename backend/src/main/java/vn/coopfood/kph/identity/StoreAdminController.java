package vn.coopfood.kph.identity;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
class StoreAdminController {
    private final StoreAdminService service;

    StoreAdminController(StoreAdminService service) {
        this.service = service;
    }

    @GetMapping("/stores")
    List<AdminStoreResponse> stores(Authentication authentication) {
        return service.stores(authentication);
    }

    @GetMapping("/regions")
    List<AdminRegionResponse> regions(Authentication authentication) {
        return service.regions(authentication);
    }

    @PostMapping("/stores")
    @ResponseStatus(HttpStatus.CREATED)
    AdminStoreResponse create(@Valid @RequestBody Create request, Authentication authentication) {
        return service.create(request, authentication);
    }

    @PatchMapping("/stores/{storeId}")
    AdminStoreResponse update(@PathVariable UUID storeId, @Valid @RequestBody Update request,
            Authentication authentication) {
        return service.update(storeId, request, authentication);
    }

    @PostMapping("/stores/{storeId}/activate")
    AdminStoreResponse activate(@PathVariable UUID storeId, @Valid @RequestBody AdminUserRequests.Reason request,
            Authentication authentication) {
        return service.activate(storeId, request, authentication);
    }

    record Create(@NotNull String code, @NotNull String name, @NotNull UUID regionId, @NotNull String reason) {}

    record Update(@NotNull String name, UUID regionId, @NotNull String reason) {}
}
