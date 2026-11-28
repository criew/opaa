package io.opaa.account;

import io.opaa.auth.LocalCredentialsRepository;
import io.opaa.auth.OidcProviderRegistry;
import io.opaa.security.ClientIpResolver;
import jakarta.servlet.Filter;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.security.authentication.AuthenticationManagerResolver;
import org.springframework.security.oauth2.server.resource.authentication.JwtIssuerAuthenticationManagerResolver;
import tools.jackson.databind.json.JsonMapper;

/**
 * Wires the local issuer's non-component parts (ADR-0033): the password policy, the resolver for
 * the resource server and, in the {@code oidc} profile, the {@code pcr} filter - a bean, not a
 * scanned component, so {@code @WebMvcTest} slices need not satisfy its dependencies.
 */
@Configuration
public class LocalAuthIssuerConfiguration {

  @Bean
  PasswordPolicy passwordPolicy(LocalAuthSettingsRepository settings) {
    return new PasswordPolicy(
        () ->
            settings
                .findSingleton()
                .map(LocalAuthSettings::getPasswordMinLength)
                .orElseGet(() -> LocalAuthSettings.Values.defaults().passwordMinLength()));
  }

  /**
   * ADR-0033, Entscheidung 8: {@link JwtIssuerAuthenticationManagerResolver} reads the token's
   * {@code iss} (without verifying it); the local issuer sits in front of the provider registry
   * with its fixed HS256 decoder, independent of any provider row and of the management switch, so
   * a local {@code SYSTEM_ADMIN} stays verifiable while the management is off.
   */
  @Bean
  AuthenticationManagerResolver<HttpServletRequest> oidcAuthenticationManagerResolver(
      OidcProviderRegistry registry, LocalAccessTokenDecoder localAccessTokenDecoder) {
    return new JwtIssuerAuthenticationManagerResolver(
        new LocalIssuerAuthenticationManagerResolver(registry, localAccessTokenDecoder));
  }

  @Bean
  @Profile("oidc")
  PasswordChangeRequiredFilter passwordChangeRequiredFilter(
      LocalCredentialsRepository credentials, JsonMapper jsonMapper, Clock clock) {
    return new PasswordChangeRequiredFilter(credentials, jsonMapper, clock);
  }

  @Bean
  @Profile("oidc")
  LocalAdminNetworkFilter localAdminNetworkFilter(
      LocalAdminNetworkPolicy networkPolicy,
      ClientIpResolver clientIpResolver,
      JsonMapper jsonMapper,
      Clock clock) {
    return new LocalAdminNetworkFilter(networkPolicy, clientIpResolver, jsonMapper, clock);
  }

  @Bean
  @Profile("oidc")
  FilterRegistrationBean<PasswordChangeRequiredFilter> passwordChangeRequiredFilterRegistration(
      PasswordChangeRequiredFilter filter) {
    return chainOnly(filter);
  }

  @Bean
  @Profile("oidc")
  FilterRegistrationBean<LocalAdminNetworkFilter> localAdminNetworkFilterRegistration(
      LocalAdminNetworkFilter filter) {
    return chainOnly(filter);
  }

  /**
   * Keeps a filter bean out of the servlet container's own filter chain: it runs only where {@link
   * OidcSecurityConfig} places it in the security chain, after authorization.
   */
  static <T extends Filter> FilterRegistrationBean<T> chainOnly(T filter) {
    FilterRegistrationBean<T> registration = new FilterRegistrationBean<>(filter);
    registration.setEnabled(false);
    return registration;
  }
}
