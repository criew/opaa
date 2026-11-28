package io.opaa.auth;

import io.micrometer.core.instrument.MeterRegistry;
import io.opaa.compliance.DataFlow;
import io.opaa.observability.MeteredHttpClient;
import io.opaa.observability.OutboundMetrics;
import io.opaa.observability.OutboundTarget;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.web.client.RestTemplate;

/**
 * The production {@link OidcJwtDecoderFactory} (ADR-0025 Entscheidung 1 and 3): a {@link
 * NimbusJwtDecoder} on the JWK set override or the address-checked {@code jwks_uri} of discovery,
 * validating expiry, issuer (byte for byte) and {@link AuthorizedPartyValidator}. The JWK set is
 * read without following redirects and with the discovery client's timeouts, as it runs on a request
 * thread. With an override no discovery happens (the Compose split).
 */
@DataFlow("oidc-provider")
public class NimbusOidcJwtDecoderFactory implements OidcJwtDecoderFactory {

  private final OidcDiscoveryClient discoveryClient;
  private final RestTemplate jwkSetClient;

  /** Every JWK set request counts in {@code opaa.outbound.requests} with target {@code oidc}. */
  public NimbusOidcJwtDecoderFactory(
      OidcDiscoveryClient discoveryClient, MeterRegistry meterRegistry) {
    this(discoveryClient, meterRegistry, OidcDiscoveryClient.REQUEST_TIMEOUT);
  }

  NimbusOidcJwtDecoderFactory(
      OidcDiscoveryClient discoveryClient, MeterRegistry meterRegistry, Duration readTimeout) {
    this.discoveryClient = discoveryClient;
    JdkClientHttpRequestFactory requestFactory =
        new JdkClientHttpRequestFactory(
            MeteredHttpClient.of(
                HttpClient.newBuilder()
                    .connectTimeout(OidcDiscoveryClient.CONNECT_TIMEOUT)
                    .followRedirects(HttpClient.Redirect.NEVER)
                    .build(),
                new OutboundMetrics(meterRegistry, OutboundTarget.OIDC, null)));
    requestFactory.setReadTimeout(readTimeout);
    this.jwkSetClient = new RestTemplate(requestFactory);
  }

  @Override
  public JwtDecoder create(OidcProvider provider) {
    String jwkSetUri = provider.getJwkSetUri();
    if (jwkSetUri == null) {
      try {
        jwkSetUri = discoveryClient.fetchDiscovery(provider.getIssuerUri()).jwksUri();
      } catch (OidcDiscoveryClient.OidcProbeException e) {
        throw new IllegalStateException(e.getMessage(), e);
      }
    }
    NimbusJwtDecoder decoder =
        NimbusJwtDecoder.withJwkSetUri(jwkSetUri).restOperations(jwkSetClient).build();
    List<OAuth2TokenValidator<Jwt>> validators = new ArrayList<>();
    validators.add(JwtValidators.createDefaultWithIssuer(provider.getIssuerUri()));
    validators.add(new AuthorizedPartyValidator(provider.getClientId()));
    decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(validators));
    return decoder;
  }
}
