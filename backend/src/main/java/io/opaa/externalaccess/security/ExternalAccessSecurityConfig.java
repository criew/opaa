package io.opaa.externalaccess.security;

import io.opaa.common.ConditionalOnFeature;
import io.opaa.common.Feature;
import io.opaa.externalaccess.ExternalAccessNetworkPolicy;
import io.opaa.externalaccess.ExternalAccessPathAllowlist;
import io.opaa.externalaccess.token.ExternalAccessTokenAuthenticator;
import io.opaa.externalaccess.token.ExternalAccessTokenService;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import tools.jackson.databind.json.JsonMapper;

/**
 * Security chain of the external-access channel (ADR-0035), in every profile. Matches every request
 * presenting an access-token-prefixed bearer value and the channel's owned paths, so a token aimed
 * elsewhere is refused with {@code 403} and never reaches the {@code oidc} or {@code dev} chain. No
 * resource server, session or CSRF. Absent while the feature is off (ADR-0044).
 */
@ConditionalOnFeature(Feature.EXTERNAL_ACCESS)
@Configuration
public class ExternalAccessSecurityConfig {

  @Bean
  @Order(Ordered.HIGHEST_PRECEDENCE + 20)
  SecurityFilterChain externalAccessSecurityFilterChain(
      HttpSecurity http,
      ExternalAccessTokenAuthenticator authenticator,
      ExternalAccessTokenService tokenService,
      ExternalAccessNetworkPolicy networkPolicy,
      ExternalAccessPathAllowlist allowlist,
      List<ExternalAccessRefusalStyle> refusalStyles,
      JsonMapper jsonMapper,
      Clock clock)
      throws Exception {
    http.securityMatcher(claimedRequests(allowlist))
        .csrf(AbstractHttpConfigurer::disable)
        .cors(Customizer.withDefaults())
        .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .addFilterBefore(
            new ExternalAccessTokenAuthenticationFilter(
                authenticator, tokenService, networkPolicy, refusalStyles, jsonMapper, clock),
            AuthorizationFilter.class)
        .authorizeHttpRequests(
            auth -> {
              for (RequestMatcher matcher : allowlist.matchers()) {
                auth.requestMatchers(matcher)
                    .hasAuthority(ExternalAccessTokenAuthenticationFilter.AUTHORITY);
              }
              auth.anyRequest().denyAll();
            });
    return http.build();
  }

  /**
   * Every request presenting an access-token value, plus the paths the channel owns outright. The
   * second part is what keeps the MCP endpoint out of the {@code dev} chain, whose {@code
   * anyRequest().permitAll()} would otherwise serve it to an anonymous caller as the development
   * user (ADR-0035, Entscheidung 1).
   */
  private static RequestMatcher claimedRequests(ExternalAccessPathAllowlist allowlist) {
    List<RequestMatcher> matchers = new ArrayList<>();
    matchers.add((RequestMatcher) ExternalAccessTokenAuthenticationFilter::carriesAccessToken);
    matchers.addAll(allowlist.ownedMatchers());
    return new OrRequestMatcher(matchers);
  }
}
