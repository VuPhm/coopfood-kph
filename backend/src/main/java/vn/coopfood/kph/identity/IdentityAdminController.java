package vn.coopfood.kph.identity;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.ResponseStatus;

@RestController
@RequestMapping("/api/v1/admin/users")
class IdentityAdminController {

    private final IdentityAdminService service;

    IdentityAdminController(IdentityAdminService service) {
        this.service = service;
    }

    @GetMapping
    List<AdminUserResponse> list(Authentication authentication) {
        return service.listUsers(authentication);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    AdminUserResponse create(@Valid @RequestBody AdminUserRequests.Create request, Authentication authentication) {
        return service.create(request, authentication);
    }

    @PatchMapping("/{userId}")
    AdminUserResponse update(@PathVariable UUID userId, @Valid @RequestBody AdminUserRequests.Update request,
            Authentication authentication) {
        return service.update(userId, request, authentication);
    }

    @PostMapping("/{userId}/reactivate")
    AdminUserResponse reactivate(@PathVariable UUID userId, @Valid @RequestBody AdminUserRequests.Reason request,
            Authentication authentication) {
        return service.reactivate(userId, request, authentication);
    }

    @PostMapping("/{userId}/password/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void resetPassword(@PathVariable UUID userId, @Valid @RequestBody AdminUserRequests.Reset request,
            Authentication authentication) {
        service.resetPassword(userId, request, authentication);
    }

    @PutMapping("/{userId}/global-roles/{role}")
    AdminUserResponse setGlobalRole(@PathVariable UUID userId, @PathVariable GlobalRole role,
            @Valid @RequestBody AdminUserRequests.Grant request, Authentication authentication) {
        return service.setGlobalRole(userId, role, request, authentication);
    }

    @GetMapping("/{userId}/region-assignments")
    List<AdminRegionAssignmentResponse> listRegionAssignments(@PathVariable UUID userId, Authentication authentication) {
        return service.listRegionAssignments(userId, authentication);
    }

    @PutMapping("/{userId}/region-assignments/{regionId}")
    List<AdminRegionAssignmentResponse> setRegionAssignment(@PathVariable UUID userId, @PathVariable UUID regionId,
            @Valid @RequestBody AdminUserRequests.Grant request, Authentication authentication) {
        return service.setRegionAssignment(userId, regionId, request, authentication);
    }

    @PostMapping("/{userId}/deactivate")
    AdminUserResponse deactivate(
            @PathVariable UUID userId,
            @Valid @RequestBody UserDeactivateRequest request,
            Authentication authentication) {
        return service.deactivate(userId, request, authentication);
    }
}
