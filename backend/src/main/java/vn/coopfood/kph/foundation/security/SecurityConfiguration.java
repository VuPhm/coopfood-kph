package vn.coopfood.kph.foundation.security;

import java.io.IOException;
import java.util.Map;

import tools.jackson.databind.ObjectMapper;

import jakarta.servlet.http.HttpServletResponse;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.authorization.AuthorizationManager;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder.SecretKeyFactoryAlgorithm;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;

import vn.coopfood.kph.identity.IdentityService;
import vn.coopfood.kph.identity.PrincipalRefreshFilter;
import vn.coopfood.kph.identity.SessionPrincipal;

@Configuration(proxyBeanMethods = false)
public class SecurityConfiguration {

    @Bean
    PasswordEncoder passwordEncoder() {
        BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder();
        Pbkdf2PasswordEncoder pbkdf2 = new Pbkdf2PasswordEncoder(
                "", 16, 600_000, SecretKeyFactoryAlgorithm.PBKDF2WithHmacSHA256);
        DelegatingPasswordEncoder encoder = new DelegatingPasswordEncoder(
                "pbkdf2", Map.of("pbkdf2", pbkdf2, "bcrypt", bcrypt));
        encoder.setDefaultPasswordEncoderForMatches(bcrypt);
        return encoder;
    }

    @Bean
    SecurityContextRepository securityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    SessionAuthenticationStrategy sessionAuthenticationStrategy() {
        return new ChangeSessionIdAuthenticationStrategy();
    }

    @Bean
    CsrfTokenRepository csrfTokenRepository() {
        HttpSessionCsrfTokenRepository repository = new HttpSessionCsrfTokenRepository();
        repository.setHeaderName("X-CSRF-TOKEN");
        return repository;
    }

    @Bean
    SecurityFilterChain applicationSecurity(
            HttpSecurity http,
            IdentityService identityService,
            SecurityContextRepository securityContextRepository,
            CsrfTokenRepository csrfTokenRepository,
            ObjectMapper objectMapper) throws Exception {
        AuthorizationManager<RequestAuthorizationContext> businessAccess = (supplier, request) -> {
            var authentication = supplier.get();
            return new AuthorizationDecision(authentication != null
                    && authentication.isAuthenticated()
                    && !(authentication instanceof AnonymousAuthenticationToken)
                    && !(authentication.getPrincipal() instanceof SessionPrincipal principal
                            && principal.passwordChangeRequired()));
        };
        return http
                .securityContext(context -> context.securityContextRepository(securityContextRepository))
                .csrf(csrf -> csrf
                        .csrfTokenRepository(csrfTokenRepository)
                        .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler())
                        .ignoringRequestMatchers("/api/v1/auth/login"))
                .authorizeHttpRequests(authorize -> authorize
                        .requestMatchers("/actuator/health", "/actuator/health/**", "/actuator/info").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/login").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/auth/session").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/v1/stores", "/api/v1/kph/stores").access(businessAccess)
                        .requestMatchers(HttpMethod.GET, "/api/v1/stores/*/date-reports", "/api/v1/stores/*/date-reports/**").access(businessAccess)
                        .requestMatchers(HttpMethod.POST, "/api/v1/stores/*/date-reports").access(businessAccess)
                        .requestMatchers(HttpMethod.GET, "/api/v1/date/stores", "/api/v1/stores/*/date-lots",
                                "/api/v1/stores/*/date-lots/*", "/api/v1/stores/*/date-sku-suggestions").access(businessAccess)
                        .requestMatchers(HttpMethod.POST, "/api/v1/stores/*/date-lots").access(businessAccess)
                        .requestMatchers(HttpMethod.POST, "/api/v1/stores/*/date-lots/*/kph").access(businessAccess)
                        .requestMatchers(HttpMethod.PUT, "/api/v1/stores/*/date-lots/*/reminder").access(businessAccess)
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/stores/*/date-lots/*").access(businessAccess)
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/password/change").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/v1/catalog/barcodes/*").access(businessAccess)
                        .requestMatchers(HttpMethod.GET, "/api/v1/stores/*/kph", "/api/v1/stores/*/kph/*/photos/*").access(businessAccess)
                        .requestMatchers(HttpMethod.POST, "/api/v1/stores/*/kph", "/api/v1/stores/*/kph/exports").access(businessAccess)
                        .requestMatchers(HttpMethod.PUT, "/api/v1/stores/*/kph/*/approval").access(businessAccess)
                        .requestMatchers(HttpMethod.GET, "/api/v1/admin/membership-stores",
                                "/api/v1/admin/stores/*/memberships").access(businessAccess)
                        .requestMatchers(HttpMethod.POST, "/api/v1/admin/stores/*/membership-user-lookup",
                                "/api/v1/admin/stores/*/memberships/*/revoke").access(businessAccess)
                        .requestMatchers(HttpMethod.PUT, "/api/v1/admin/stores/*/memberships/*").access(businessAccess)
                        .requestMatchers(HttpMethod.GET, "/api/v1/admin/kph",
                                "/api/v1/admin/kph/stores/*/records/*/photos/*").access(businessAccess)
                        .requestMatchers(HttpMethod.GET, "/api/v1/admin/stores", "/api/v1/admin/regions").access(businessAccess)
                        .requestMatchers(HttpMethod.POST, "/api/v1/admin/stores",
                                "/api/v1/admin/stores/*/activate").access(businessAccess)
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/admin/stores/*").access(businessAccess)
                        .requestMatchers("/api/v1/admin/users/**").access(businessAccess)
                        .requestMatchers("/api/v1/admin/lifecycle/**").access(businessAccess)
                        .requestMatchers("/api/v1/admin/catalog/imports/**").access(businessAccess)
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/logout").authenticated()
                        .anyRequest().denyAll())
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(authenticationEntryPoint(objectMapper))
                        .accessDeniedHandler(accessDeniedHandler(objectMapper)))
                .requestCache(cache -> cache.disable())
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .addFilterAfter(
                        new PrincipalRefreshFilter(identityService, securityContextRepository),
                        SecurityContextHolderFilter.class)
                .build();
    }

    private AuthenticationEntryPoint authenticationEntryPoint(ObjectMapper objectMapper) {
        return (request, response, exception) -> writeProblem(
                objectMapper,
                response,
                HttpStatus.UNAUTHORIZED,
                "AUTHENTICATION_REQUIRED",
                "Authentication is required.");
    }

    private AccessDeniedHandler accessDeniedHandler(ObjectMapper objectMapper) {
        return (request, response, exception) -> {
            boolean csrfFailure = exception instanceof CsrfException;
            writeProblem(
                    objectMapper,
                    response,
                    HttpStatus.FORBIDDEN,
                    csrfFailure ? "CSRF_VALIDATION_FAILED" : "ACCESS_DENIED",
                    csrfFailure ? "CSRF validation failed." : "Access is denied.");
        };
    }

    private void writeProblem(
            ObjectMapper objectMapper,
            HttpServletResponse response,
            HttpStatus status,
            String code,
            String detail) throws IOException {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(status.getReasonPhrase());
        problem.setProperty("code", code);
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        objectMapper.writeValue(response.getOutputStream(), problem);
    }
}
