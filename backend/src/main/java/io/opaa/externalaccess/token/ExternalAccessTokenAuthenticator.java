package io.opaa.externalaccess.token;

import io.opaa.auth.AccountUsability;
import io.opaa.auth.LocalIssuer;
import io.opaa.auth.User;
import io.opaa.auth.UserRepository;
import io.opaa.common.Feature;
import io.opaa.common.FeatureFlags;
import io.opaa.externalaccess.ExternalAccessSettingsService;
import io.opaa.library.ExternalAccessProperties;
import io.opaa.security.LocalAuthKeyService;
import io.opaa.security.LocalAuthKeyService.Purpose;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Resolves a bearer value into person or service account plus token id, or a named refusal
 * (ADR-0035, Entscheidung 2, 7). The whole chain (switch, row, expiry, revocation, {@link
 * AccountUsability}) runs uncached on every call. A provider account counts only while its last
 * sign-in is within {@link ExternalAccessProperties#providerSignInMaxAgeDays}. Nothing here or in a
 * caller logs the value or its prefix.
 */
@Service
public class ExternalAccessTokenAuthenticator {

  private final ExternalAccessTokenRepository tokens;
  private final ServiceAccountTokenRepository serviceAccountTokens;
  private final ServiceAccountRepository serviceAccounts;
  private final UserRepository users;
  private final AccountUsability usability;
  private final LocalAuthKeyService keys;
  private final ExternalAccessSettingsService settings;
  private final Clock clock;
  private final FeatureFlags featureFlags;
  private final Duration providerSignInMaxAge;

  public ExternalAccessTokenAuthenticator(
      ExternalAccessTokenRepository tokens,
      ServiceAccountTokenRepository serviceAccountTokens,
      ServiceAccountRepository serviceAccounts,
      UserRepository users,
      AccountUsability usability,
      LocalAuthKeyService keys,
      ExternalAccessSettingsService settings,
      Clock clock,
      FeatureFlags featureFlags,
      ExternalAccessProperties properties) {
    this.tokens = tokens;
    this.serviceAccountTokens = serviceAccountTokens;
    this.serviceAccounts = serviceAccounts;
    this.users = users;
    this.usability = usability;
    this.keys = keys;
    this.settings = settings;
    this.clock = clock;
    this.featureFlags = featureFlags;
    this.providerSignInMaxAge = Duration.ofDays(properties.providerSignInMaxAgeDays());
  }

  /** The per-call check; see the class Javadoc for its order and its cost. */
  @Transactional(readOnly = true)
  public Result authenticate(String rawValue) {
    if (switchedOff()) {
      return new Result.Refused(ExternalAccessTokenRejection.CHANNEL_CLOSED);
    }
    if (!settings.isEnabled()) {
      // Checked before the lookup: a closed channel answers the same way for every value, so a
      // Notaus does not turn into an oracle for which values exist.
      return new Result.Refused(ExternalAccessTokenRejection.CHANNEL_CLOSED);
    }
    return check(rawValue);
  }

  /**
   * The same chain with the switch evaluated last, so {@link
   * ExternalAccessTokenRejection#CHANNEL_CLOSED} means "would work if open". Makes the caller an
   * oracle for existing values; only the MCP endpoint may use it (ADR-0035).
   */
  @Transactional(readOnly = true)
  public Result authenticateWithSwitchLast(String rawValue) {
    if (switchedOff()) {
      return new Result.Refused(ExternalAccessTokenRejection.CHANNEL_CLOSED);
    }
    Result result = check(rawValue);
    if (!settings.isEnabled()) {
      return !(result instanceof Result.Refused)
          ? new Result.Refused(ExternalAccessTokenRejection.CHANNEL_CLOSED)
          : result;
    }
    return result;
  }

  /**
   * The feature switched off for the installation (ADR-0044): nothing authenticates and no value is
   * looked up, on either path - the oracle {@link #authenticateWithSwitchLast} pays for would serve
   * a channel that does not exist.
   */
  private boolean switchedOff() {
    return !featureFlags.isEnabled(Feature.EXTERNAL_ACCESS);
  }

  private Result check(String rawValue) {
    if (!ExternalAccessTokenValues.looksLikeAccessToken(rawValue)) {
      return new Result.Refused(ExternalAccessTokenRejection.INVALID_TOKEN);
    }
    String lookupHash = keys.lookupHash(Purpose.EXTERNAL_ACCESS_TOKEN_LOOKUP, rawValue);
    Optional<ExternalAccessToken> found = tokens.findByTokenLookupHash(lookupHash);
    if (found.isEmpty()) {
      return checkServiceAccountToken(lookupHash);
    }
    ExternalAccessToken token = found.get();
    Instant now = clock.instant();
    if (token.getRevokedAt() != null) {
      return new Result.Refused(
          token.getRevocationReason() == ExternalAccessTokenRevocationReason.EXPIRED
              ? ExternalAccessTokenRejection.TOKEN_EXPIRED
              : ExternalAccessTokenRejection.TOKEN_REVOKED);
    }
    if (!token.getExpiresAt().isAfter(now)) {
      return new Result.Refused(ExternalAccessTokenRejection.TOKEN_EXPIRED);
    }
    User user = users.findById(token.getUserId()).orElse(null);
    if (user == null) {
      return new Result.Refused(ExternalAccessTokenRejection.INVALID_TOKEN);
    }
    if (!usability.stateOf(user).isUsable()) {
      // A token that outlives a lock, an expiry or the provider of its account would be the most
      // convenient way around the account lifecycle; inactivity is a rule for connections only.
      return new Result.Refused(ExternalAccessTokenRejection.ACCOUNT_NOT_ACTIVE);
    }
    if (providerSignInTooOld(user, now)) {
      return new Result.Refused(ExternalAccessTokenRejection.SIGN_IN_REQUIRED);
    }
    return new Result.Authenticated(user, token.getId(), token.getLastUsedOn());
  }

  /**
   * The same chain for a token of a service account (ADR-0035, Entscheidung 7): revocation, expiry
   * and the account itself. No person is asked - a locked or deleted responsible person leaves the
   * token working, which is the point of a service account.
   */
  private Result checkServiceAccountToken(String lookupHash) {
    ServiceAccountToken token = serviceAccountTokens.findByTokenLookupHash(lookupHash).orElse(null);
    if (token == null) {
      return new Result.Refused(ExternalAccessTokenRejection.INVALID_TOKEN);
    }
    if (token.getRevokedAt() != null) {
      return new Result.Refused(
          token.getRevocationReason() == ExternalAccessTokenRevocationReason.EXPIRED
              ? ExternalAccessTokenRejection.TOKEN_EXPIRED
              : ExternalAccessTokenRejection.TOKEN_REVOKED);
    }
    if (!token.getExpiresAt().isAfter(clock.instant())) {
      return new Result.Refused(ExternalAccessTokenRejection.TOKEN_EXPIRED);
    }
    ServiceAccount account = serviceAccounts.findById(token.getServiceAccountId()).orElse(null);
    if (account == null) {
      return new Result.Refused(ExternalAccessTokenRejection.INVALID_TOKEN);
    }
    if (!account.isActive()) {
      return new Result.Refused(ExternalAccessTokenRejection.ACCOUNT_NOT_ACTIVE);
    }
    return new Result.ServiceAccountAuthenticated(
        account.getId(), account.getOrganizationId(), account.getName(), token.getId());
  }

  /**
   * A local account is left out: its lifecycle is decided in OPAA itself. One that never signed in
   * counts from its creation, as for the inactivity of {@link AccountUsability}.
   */
  private boolean providerSignInTooOld(User user, Instant now) {
    if (LocalIssuer.URN.equals(user.getIssuer())) {
      return false;
    }
    Instant lastSignIn =
        user.getLastLoginAt() != null ? user.getLastLoginAt() : user.getCreatedAt();
    return lastSignIn == null || lastSignIn.isBefore(now.minus(providerSignInMaxAge));
  }

  /** Outcome of {@link #authenticate}. */
  public sealed interface Result {

    /**
     * The person behind the value, the token id every scope check needs and the day of use the row
     * already carries - so the caller can skip a second write without a second query.
     */
    record Authenticated(User user, UUID tokenId, LocalDate lastUsedOn) implements Result {}

    /**
     * A token of a service account: the account, its organization and name, and the token id. No
     * day of use - the use of a service-account token is not recorded at all.
     */
    record ServiceAccountAuthenticated(
        UUID serviceAccountId, UUID organizationId, String name, UUID tokenId) implements Result {}

    /** Refused, with the reason {@code WWW-Authenticate} names. */
    record Refused(ExternalAccessTokenRejection rejection) implements Result {}
  }
}
