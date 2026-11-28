package io.opaa.auth;

import java.util.Map;
import org.springframework.security.oauth2.jwt.Jwt;

/**
 * What a token says about its bearer via the provider's {@link OidcClaimMapping} (ADR-0025,
 * Entscheidung 4): address, display name (claim, then {@code preferred_username}, never the
 * subject), roles and groups. {@link TokenRoles} and {@link TokenGroups} keep a missing claim
 * ({@code CLAIM_MISSING}) apart from an empty one, which would demote or revoke everything.
 */
public record TokenClaims(
    String subject,
    String issuer,
    String email,
    String displayName,
    TokenRoles roles,
    TokenGroups groups) {

  static final String PREFERRED_USERNAME_CLAIM = "preferred_username";

  public static TokenClaims read(Jwt jwt, OidcClaimMapping mapping) {
    Map<String, Object> claims = jwt.getClaims();
    String displayName = ClaimPaths.string(claims, mapping.displayNameClaim());
    if (displayName == null) {
      displayName = ClaimPaths.string(claims, PREFERRED_USERNAME_CLAIM);
    }
    return new TokenClaims(
        jwt.getSubject(),
        JwtUserClaims.issuer(jwt),
        ClaimPaths.string(claims, mapping.emailClaim()),
        displayName,
        TokenRoles.read(claims, mapping.rolesClaim()),
        TokenGroups.read(claims, mapping.groupsClaim()));
  }
}
