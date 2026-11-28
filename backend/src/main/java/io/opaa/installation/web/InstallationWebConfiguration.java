package io.opaa.installation.web;

import io.opaa.common.InstallationStatus;
import io.opaa.observability.RequestIdFilter;
import java.time.Clock;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import tools.jackson.databind.json.JsonMapper;

/**
 * The web side of the installation: the gate filter at {@code HIGHEST_PRECEDENCE + 1} (after
 * request id and server observation), the access filter behind it, and an own security chain for
 * {@code /api/v1/installation} before the {@code oidc} and {@code dev} chains, without resource
 * server, session or CSRF; {@link InstallationAccessGuard} checks the token.
 */
@Configuration
class InstallationWebConfiguration {

  @Bean
  FilterRegistrationBean<InstallationGateFilter> installationGateFilterRegistration(
      InstallationStatus status, JsonMapper jsonMapper, Clock clock) {
    var registration =
        new FilterRegistrationBean<>(new InstallationGateFilter(status, jsonMapper, clock));
    registration.addUrlPatterns("/*");
    registration.setOrder(RequestIdFilter.ORDER + 2);
    return registration;
  }

  @Bean
  FilterRegistrationBean<InstallationAccessFilter> installationAccessFilterRegistration(
      InstallationAccessGuard guard, JsonMapper jsonMapper, Clock clock) {
    var registration =
        new FilterRegistrationBean<>(new InstallationAccessFilter(guard, jsonMapper, clock));
    registration.addUrlPatterns("/api/*");
    registration.setOrder(RequestIdFilter.ORDER + 3);
    return registration;
  }

  @Bean
  @Order(Ordered.HIGHEST_PRECEDENCE + 11)
  SecurityFilterChain installationSecurityFilterChain(HttpSecurity http) throws Exception {
    return http.securityMatcher(
            new OrRequestMatcher(
                PathPatternRequestMatcher.withDefaults()
                    .matcher(InstallationGateFilter.INSTALLATION_PATH),
                PathPatternRequestMatcher.withDefaults()
                    .matcher(InstallationGateFilter.INSTALLATION_PATH + "/**")))
        .csrf(AbstractHttpConfigurer::disable)
        .cors(Customizer.withDefaults())
        .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
        .build();
  }
}
