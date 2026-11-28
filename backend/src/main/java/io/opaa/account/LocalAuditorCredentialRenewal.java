package io.opaa.account;

import io.opaa.account.LocalActionTokenService.IssuedActionToken;
import io.opaa.auth.AuditorCredentialRenewal;
import io.opaa.auth.LocalCredentials;
import io.opaa.auth.LocalCredentialsRepository;
import io.opaa.auth.User;
import io.opaa.common.PublicBaseUrl;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

/**
 * A local account receiving the AUDITOR role gets credentials only its person holds: password,
 * sessions ({@link LocalAccountSessionsEndedEvent}) and open links end, and one set-password link
 * with invitation lifetime is returned, never mailed.
 */
@Component
public class LocalAuditorCredentialRenewal implements AuditorCredentialRenewal {

  private final LocalCredentialsRepository credentials;
  private final LocalAuthSettingsRepository settings;
  private final LocalActionTokenService actionTokens;
  private final LocalRefreshTokenRepository refreshTokens;
  private final PublicBaseUrl publicBaseUrl;
  private final ApplicationEventPublisher events;
  private final Clock clock;

  public LocalAuditorCredentialRenewal(
      LocalCredentialsRepository credentials,
      LocalAuthSettingsRepository settings,
      LocalActionTokenService actionTokens,
      LocalRefreshTokenRepository refreshTokens,
      PublicBaseUrl publicBaseUrl,
      ApplicationEventPublisher events,
      Clock clock) {
    this.events = events;
    this.credentials = credentials;
    this.settings = settings;
    this.actionTokens = actionTokens;
    this.refreshTokens = refreshTokens;
    this.publicBaseUrl = publicBaseUrl;
    this.clock = clock;
  }

  /**
   * The link is absolute with a public base URL and a path relative to the installation without
   * one; empty for an account without local credentials.
   */
  @Override
  public Optional<String> renew(User user, UUID actorUserId) {
    Optional<LocalCredentials> found = credentials.findById(user.getId());
    if (found.isEmpty()) {
      return Optional.empty();
    }
    Instant now = clock.instant();
    LocalCredentials row = found.get();
    row.discardPassword(now);
    row.endAllSessions(now);
    credentials.save(row);
    actionTokens.consumeOpen(user.getId(), ActionTokenPurpose.SET_PASSWORD);
    actionTokens.consumeOpen(user.getId(), ActionTokenPurpose.RESET_PASSWORD);
    actionTokens.consumeOpen(user.getId(), ActionTokenPurpose.HANDOVER);
    refreshTokens.revokeAllForUser(user.getId(), RevocationReason.ADMIN, now);
    credentials.flush();
    events.publishEvent(
        LocalAccountSessionsEndedEvent.by(user, RevocationReason.ADMIN, actorUserId));
    int ttlHours =
        settings
            .findSingleton()
            .map(LocalAuthSettings::values)
            .orElseGet(LocalAuthSettings.Values::defaults)
            .invitationTokenTtlHours();
    IssuedActionToken link =
        actionTokens.issue(
            user.getId(), ActionTokenPurpose.SET_PASSWORD, Duration.ofHours(ttlHours));
    return Optional.of(LocalAccountLinks.setPasswordLink(publicBaseUrl, link.rawToken()));
  }
}
