package vn.coopfood.kph.identity;

import java.time.Clock;
import java.util.HashMap;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/** Bounds attempts before password hashing without accepting forwarded addresses from clients. */
@Component
class LoginAttemptLimiter {
    private static final int MAX_ATTEMPTS = 60;
    private static final int MAX_SOURCES = 4096;
    private final Clock clock;
    private final Map<String, Integer> attempts = new HashMap<>();
    private long window = Long.MIN_VALUE;

    LoginAttemptLimiter(Clock clock) {
        this.clock = clock;
    }

    synchronized void check(String source) {
        long minute = Math.floorDiv(clock.instant().getEpochSecond(), 60);
        if (minute != window) {
            attempts.clear();
            window = minute;
        }
        Integer count = attempts.get(source);
        if ((count == null && attempts.size() >= MAX_SOURCES) || (count != null && count >= MAX_ATTEMPTS)) {
            throw new IdentityProblemException(HttpStatus.TOO_MANY_REQUESTS, "LOGIN_RATE_LIMITED",
                    "Too many sign-in attempts. Wait before trying again.");
        }
        attempts.put(source, count == null ? 1 : count + 1);
    }
}
