package vn.coopfood.kph.identity;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LoginAttemptLimiterTest {
    @Test
    void limitsOneSourceUntilTheNextMinute() {
        TestClock clock = new TestClock();
        LoginAttemptLimiter limiter = new LoginAttemptLimiter(clock);

        for (int attempt = 0; attempt < 60; attempt++) {
            limiter.check("192.0.2.1");
        }
        assertThatThrownBy(() -> limiter.check("192.0.2.1"))
                .isInstanceOf(IdentityProblemException.class)
                .hasMessageContaining("Too many sign-in attempts");
        limiter.check("192.0.2.2");

        clock.time = clock.time.plusSeconds(60);
        limiter.check("192.0.2.1");
    }

    private static final class TestClock extends Clock {
        private Instant time = Instant.parse("2026-11-30T01:23:30Z");

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return Clock.fixed(time, zone);
        }

        @Override
        public Instant instant() {
            return time;
        }
    }
}
