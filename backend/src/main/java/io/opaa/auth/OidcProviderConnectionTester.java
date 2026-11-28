package io.opaa.auth;

import com.nimbusds.jose.jwk.JWKSet;
import io.opaa.compliance.DataFlow;

/**
 * Probes a provider before it is saved ("Verbindungstest"): discovery must be reachable and name
 * the same issuer byte for byte, the JWK set must carry a key. With an override an unreachable
 * issuer is no failure (Compose split) and the outcome says what was verified; a
 * reached-and-rejected issuer fails. German outcomes, no stack traces; fetching and address policy
 * are {@link OidcDiscoveryClient}'s.
 */
@DataFlow("oidc-provider")
public class OidcProviderConnectionTester {

  private final OidcDiscoveryClient discoveryClient;

  public OidcProviderConnectionTester(OidcDiscoveryClient discoveryClient) {
    this.discoveryClient = discoveryClient;
  }

  /** German, user-facing outcome of one probe. */
  public record TestOutcome(boolean success, String message) {}

  public TestOutcome test(String issuerUri, String jwkSetUri) {
    if (issuerUri != null && LocalIssuer.URN.equals(issuerUri.trim())) {
      // ADR-0033, Entscheidung 4: the LOCAL row has no discovery and no JWK set to probe
      return new TestOutcome(true, "Für die lokalen Konten entfällt der Verbindungstest.");
    }
    String override = jwkSetUri == null || jwkSetUri.isBlank() ? null : jwkSetUri.trim();
    String jwksAddress;
    String discoveryNote = "Discovery-Dokument gefunden";
    try {
      OidcDiscoveryClient.Discovery discovery = discoveryClient.fetchDiscovery(issuerUri);
      jwksAddress = override == null ? discovery.jwksUri() : override;
    } catch (OidcDiscoveryClient.OidcProbeException e) {
      if (override == null || !e.isUnreachable()) {
        return new TestOutcome(false, e.getMessage());
      }
      jwksAddress = override;
      discoveryNote =
          "Discovery-Dokument vom Backend aus nicht erreichbar ("
              + e.getMessage()
              + "; im Betrieb liest das Backend nur die JWK-Set-Adresse)";
    }
    int keys;
    try {
      keys = JWKSet.parse(discoveryClient.fetchJwkSet(jwksAddress)).getKeys().size();
    } catch (OidcDiscoveryClient.OidcProbeException e) {
      return new TestOutcome(false, e.getMessage());
    } catch (Exception e) {
      return new TestOutcome(false, "Das JWK-Set ist nicht lesbar.");
    }
    if (keys == 0) {
      return new TestOutcome(false, "Das JWK-Set enthält keinen Schlüssel.");
    }
    return new TestOutcome(
        true,
        "Anbieter erreichbar: "
            + discoveryNote
            + ", JWK-Set mit "
            + keys
            + " Schlüssel"
            + (keys == 1 ? "" : "n")
            + ".");
  }
}
