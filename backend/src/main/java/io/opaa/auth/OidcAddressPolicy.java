package io.opaa.auth;

import io.opaa.common.ValidationException;
import io.opaa.security.TargetAddressValidator;
import io.opaa.security.TargetAddressValidator.Scope;
import java.io.IOException;
import java.net.URI;

/**
 * SSRF policy for every address fetched for a provider (ADR-0025 Entscheidung 3): issuer, JWK set
 * override, discovered {@code jwks_uri} and the directory access's admin API address. Built from
 * {@code opaa.auth.oidc.target-validation}, independent of the indexing check; no address is
 * exempt. Applied at save time, at use time ({@link OidcProviderRegistry}, directory run) and
 * before a connection test sends anything ({@link OidcDiscoveryClient}).
 */
public class OidcAddressPolicy {

  static final String ALLOWLIST_HINT =
      "Interne Adressen gibt der Betrieb über OPAA_OIDC_TARGET_VALIDATION_ALLOWLIST frei.";

  private final TargetAddressValidator validator;

  public OidcAddressPolicy(TargetAddressValidator validator) {
    this.validator = validator;
  }

  /** The production policy: the configured allowlist. */
  public static OidcAddressPolicy fromProperties(AuthProperties.OidcAuth oidc) {
    return new OidcAddressPolicy(
        new TargetAddressValidator(
            oidc.targetValidation().enabled(), oidc.targetValidation().allowlist()));
  }

  /**
   * @param fieldLabel the German field name for the message ({@code "Issuer-URI"}, {@code
   *     "JWK-Set-URI"})
   * @throws ValidationException when {@code uri} is malformed or resolves into a blocked range
   */
  public void requireAllowed(String uri, String fieldLabel) {
    URI parsed = OidcIssuerUris.requireHttpUri(uri, fieldLabel);
    try {
      validator.validate(parsed, Scope.STORED_TARGET);
    } catch (IOException e) {
      throw new ValidationException(fieldLabel + ": " + e.getMessage() + " " + ALLOWLIST_HINT);
    }
  }
}
