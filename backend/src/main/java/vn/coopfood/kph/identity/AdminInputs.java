package vn.coopfood.kph.identity;

import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;

final class AdminInputs {
    private static final Pattern EDGE_SPACE = Pattern.compile(
            "^[\\s\\p{Zs}\\u2028\\u2029\\uFEFF]+|[\\s\\p{Zs}\\u2028\\u2029\\uFEFF]+$");

    private AdminInputs() {}

    static String text(String value, int limit, String code, String detail) {
        String trimmed = value == null ? "" : EDGE_SPACE.matcher(value).replaceAll("");
        if (trimmed.isEmpty() || trimmed.codePointCount(0, trimmed.length()) > limit) {
            throw new IdentityAdminException(HttpStatus.UNPROCESSABLE_ENTITY, code, detail);
        }
        return trimmed;
    }

    static String reason(String value) {
        return text(value, 500, "ADMIN_REASON_INVALID", "A nonblank reason from 1 to 500 characters is required.");
    }
}
