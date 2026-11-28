package io.opaa.auth;

import io.opaa.security.ManagementPortMetrics;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AuthorizeHttpRequestsConfigurer;

/**
 * The authorization rules both API chains share, in this order: {@link #leading} opens the chain, a
 * chain may add rules of its own after it, and {@link #trailing} closes it. Development and
 * production therefore decide alike for every path neither adds a rule for.
 */
public final class ApiAuthorizationRules {

  private ApiAuthorizationRules() {}

  /** Health, actuator, metrics and the public sign-in configuration. */
  public static void leading(
      AuthorizeHttpRequestsConfigurer<HttpSecurity>.AuthorizationManagerRequestMatcherRegistry auth,
      ObjectProvider<ManagementPortMetrics> managementPortMetrics) {
    auth.requestMatchers("/api/health")
        .permitAll()
        .requestMatchers(
            "/actuator/health",
            // the two probes a load balancer or a container health check reads; they
            // answer a status, never details
            "/actuator/health/readiness",
            "/actuator/health/liveness",
            "/actuator/info")
        .permitAll()
        // Metrics name paths, libraries and load: open on a management port of their
        // own, which a network policy opens to the scraper alone, else only signed in.
        .requestMatchers(ManagementPortMetrics.onManagementPort(managementPortMetrics))
        .permitAll()
        .requestMatchers(ManagementPortMetrics.anyPort())
        .authenticated()
        // Every other health group needs a token: the endpoint computes its
        // contributors before it decides what to show, so an anonymous call to
        // embedding-model or vector-store would trigger a real embedding call and a
        // real similarity search - outside the rate limit, which only covers /api. Two
        // stars, not one: the health endpoint selector matches all remaining path
        // segments, so a single star would leave /actuator/health/<group>/<component>
        // on anyRequest().permitAll().
        .requestMatchers("/actuator/health/**")
        .authenticated()
        // Everything else of the actuator - its link list and any endpoint an operator
        // exposes on top (env, heapdump) - needs a sign-in, on every port.
        .requestMatchers("/actuator", "/actuator/**")
        .authenticated()
        .requestMatchers("/api/v1/auth/config")
        .permitAll();
  }

  /** Branding, the self-disclosure download, then {@code /api/**} signed in, the rest open. */
  public static void trailing(
      AuthorizeHttpRequestsConfigurer<HttpSecurity>.AuthorizationManagerRequestMatcherRegistry
          auth) {
    // Branding is readable without authentication. The sign-in page is the first
    // thing a user sees and has to carry the operator's own product name, claim,
    // logo and background - it renders before there is a session, so an
    // authenticated-only endpoint could not brand it at all. What this exposes is
    // deliberate and bounded: the name, claim, accent colour and images of the
    // deployment - that is, which Behörde runs it, which anyone reaching its
    // sign-in page in the first place can already tell. No user, space, library or
    // configuration data is reachable through these paths.
    auth.requestMatchers(
            "/api/v1/branding",
            "/api/v1/branding/logo",
            "/api/v1/branding/login-logo",
            "/api/v1/branding/login-background")
        .permitAll()
        // The browser downloads the self-disclosure by a native form submission, which
        // carries no bearer token; the one-time ticket in the body is its only
        // credential, issued after a recent sign-in (SelfDisclosureService).
        .requestMatchers(HttpMethod.POST, "/api/v1/me/self-disclosure/download")
        .permitAll()
        .requestMatchers("/api/**")
        .authenticated()
        .anyRequest()
        .permitAll();
  }
}
