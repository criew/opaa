package io.opaa.account;

import io.opaa.api.types.LockReason;
import io.opaa.auth.LocalAccountAccess;
import io.opaa.auth.LocalCredentials;
import io.opaa.auth.LocalCredentialsRepository;
import io.opaa.auth.LocalIssuer;
import io.opaa.auth.OidcProviderRegistry;
import io.opaa.auth.UserRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.EnumSet;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

/**
 * The revocation validator of the local issuer (ADR-0033, Entscheidung 8), after signature, issuer
 * and expiry: management switch first (Entscheidung 4), then {@code jti} denylist and the {@code
 * local_credentials} row (state, and session generation equal to {@value
 * LocalAccessTokenService#SESSION_GENERATION_CLAIM}, ADR-0053; missing claim is malformed). Fails
 * closed; each refusal is a {@link LocalTokenRejection}; no local account means refused, never
 * provisioned.
 */
@Component
public class LocalTokenValidator {

  private final LocalCredentialsRepository credentials;
  private final UserRepository users;
  private final LocalRefreshTokenRepository refreshTokens;
  private final LocalTokenRevocationService revocation;
  private final OidcProviderRegistry registry;
  private final Clock clock;

  public LocalTokenValidator(
      LocalCredentialsRepository credentials,
      UserRepository users,
      LocalRefreshTokenRepository refreshTokens,
      LocalTokenRevocationService revocation,
      OidcProviderRegistry registry,
      Clock clock) {
    this.credentials = credentials;
    this.users = users;
    this.refreshTokens = refreshTokens;
    this.revocation = revocation;
    this.registry = registry;
    this.clock = clock;
  }

  public Optional<LocalTokenRejection> rejectionFor(Jwt jwt) {
    String jti = jwt.getId();
    Instant issuedAt = jwt.getIssuedAt();
    UUID userId = subjectOf(jwt);
    Object generation = jwt.getClaim(LocalAccessTokenService.SESSION_GENERATION_CLAIM);
    if (jti == null
        || issuedAt == null
        || userId == null
        || !(generation instanceof Long || generation instanceof Integer)) {
      return Optional.of(new LocalTokenRejection(LocalTokenMarkers.MALFORMED_TOKEN, null));
    }
    if (!registry.localAccountsEnabled() && !passesManagementSwitch(userId)) {
      return Optional.of(new LocalTokenRejection(LocalTokenMarkers.LOCAL_ACCOUNTS_DISABLED, null));
    }
    if (revocation.isDenylisted(jti)) {
      return Optional.of(
          new LocalTokenRejection(
              LocalTokenMarkers.SESSION_REVOKED, latestRevocationCause(userId)));
    }
    LocalCredentials row = credentials.findById(userId).orElse(null);
    if (row == null) {
      // A handed-over account (ADR-0033, Entscheidung 12) has no credentials row any more, but its
      // revoked families still name the act - so a token left in another tab says what happened
      // instead of the bare "unknown account" every other missing row means.
      String cause = latestRevocationCause(userId);
      return Optional.of(
          LocalTokenRejection.HANDED_OVER_CAUSE.equals(cause)
              ? new LocalTokenRejection(LocalTokenMarkers.SESSION_REVOKED, cause)
              : new LocalTokenRejection(LocalTokenMarkers.UNKNOWN_ACCOUNT, null));
    }
    Instant now = clock.instant();
    if (!LocalAccountAccess.isLoginCapable(row, now)) {
      // fail closed: whatever is not ACTIVE is refused, the two named states with their marker
      return Optional.of(
          switch (row.state(now)) {
            case LOCKED ->
                new LocalTokenRejection(LocalTokenMarkers.ACCOUNT_LOCKED, lockCause(row));
            case EXPIRED -> new LocalTokenRejection(LocalTokenMarkers.ACCOUNT_EXPIRED, null);
            default -> new LocalTokenRejection(LocalTokenMarkers.ACCOUNT_NOT_ACTIVE, null);
          });
    }
    if (((Number) generation).longValue() != row.getSessionGeneration()) {
      return Optional.of(
          new LocalTokenRejection(
              LocalTokenMarkers.SESSION_REVOKED, latestRevocationCause(userId)));
    }
    return Optional.empty();
  }

  /**
   * Whether the management switch lets this token through: a local {@code SYSTEM_ADMIN} passes
   * (ADR-0033, Entscheidung 4), and so does a handed-over account (Entscheidung 12), which then
   * hits the refusal naming the handover. Safe because {@code LocalHandoverAccountService#redeem}
   * is the only rewriter of {@code users.issuer} and deletes the credentials row in the same
   * transaction.
   */
  private boolean passesManagementSwitch(UUID userId) {
    return users
        .findById(userId)
        .map(
            user ->
                !LocalIssuer.URN.equals(user.getIssuer())
                    || LocalAccountAccess.passesManagementSwitch(registry, user))
        .orElse(false);
  }

  /** A temporary lockout without a stored reason is the one after failed sign-ins. */
  private static String lockCause(LocalCredentials row) {
    LockReason reason = row.getLockedReason();
    if (reason == null) {
      reason = LockReason.FAILED_LOGINS;
    }
    return LocalTokenRejection.causeOf(reason);
  }

  /** The revocation reasons that are administrative acts - the ones a marker may name. */
  static final Set<RevocationReason> ACTS =
      EnumSet.of(
          RevocationReason.ACCOUNT_LOCKED,
          RevocationReason.PASSWORD_CHANGED,
          RevocationReason.ADMIN_RESET,
          RevocationReason.ADMIN,
          RevocationReason.REUSE_DETECTED,
          RevocationReason.HANDED_OVER);

  /**
   * The cause of the most recent administrative revocation among the account's refresh families -
   * the act that ended the sessions; only read on the refusal path. Routine {@code ROTATED} and the
   * person's own {@code LOGOUT} rows are skipped so they never hide the act.
   */
  private String latestRevocationCause(UUID userId) {
    return refreshTokens
        .findFirstByUserIdAndRevocationReasonInOrderByRevokedAtDesc(userId, ACTS)
        .map(LocalRefreshToken::getRevocationReason)
        .map(LocalTokenRejection::causeOf)
        .orElse(null);
  }

  private static UUID subjectOf(Jwt jwt) {
    String subject = jwt.getSubject();
    if (subject == null) {
      return null;
    }
    try {
      return UUID.fromString(subject);
    } catch (IllegalArgumentException notAUuid) {
      return null;
    }
  }
}
