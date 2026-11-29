package vn.coopfood.kph.identity;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

final class AdminUserRequests {
    private AdminUserRequests() {}

    record Create(@NotNull String username, @NotNull String displayName,
            @NotNull @Size(max = 128) String temporaryPassword, @NotNull String reason) {}

    record Update(@NotNull String displayName, @NotNull String reason) {}

    record Reset(@NotNull @Size(max = 128) String temporaryPassword, @NotNull String reason) {}

    record Grant(@NotNull Boolean active, @NotNull String reason) {}

    record Reason(@NotNull String reason) {}
}
