package vn.coopfood.kph.identity;

import com.fasterxml.jackson.annotation.JsonInclude;

public record SessionResponse(SessionUser user, String csrfToken,
        @JsonInclude(JsonInclude.Include.NON_DEFAULT) boolean passwordChangeRequired) {
}
