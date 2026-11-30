package vn.coopfood.kph.identity;

import java.util.Map;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder.SecretKeyFactoryAlgorithm;

/** Shared credential format for the application and the local operator commands. */
public final class IdentityPasswordEncoder {
    private IdentityPasswordEncoder() {}

    public static PasswordEncoder create() {
        BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder();
        Pbkdf2PasswordEncoder pbkdf2 = new Pbkdf2PasswordEncoder(
                "", 16, 600_000, SecretKeyFactoryAlgorithm.PBKDF2WithHmacSHA256);
        DelegatingPasswordEncoder encoder = new DelegatingPasswordEncoder(
                "pbkdf2", Map.of("pbkdf2", pbkdf2, "bcrypt", bcrypt));
        encoder.setDefaultPasswordEncoderForMatches(bcrypt);
        return encoder;
    }
}
