package io.opaa.externalaccess.token;

import io.opaa.account.LocalAccountAccessEndedEvent;
import io.opaa.account.LocalAccountSessionsEndedEvent;
import io.opaa.auth.OidcIssuerUris;
import io.opaa.auth.OidcProviderDeletedEvent;
import io.opaa.auth.User;
import io.opaa.auth.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Ends the access tokens of a person whose access ended (lock, redeemed handover) and of a local
 * account whose sessions all ended, so no token from a taken-over session outlives the clean-up. A
 * plain {@code @EventListener}: runs in the act's transaction, so both commit together or not at
 * all.
 */
@Component
public class ExternalAccessTokenAccountLifecycleListener {

  private static final Logger log =
      LoggerFactory.getLogger(ExternalAccessTokenAccountLifecycleListener.class);

  private final ExternalAccessTokenLapseService lapses;
  private final UserRepository users;

  public ExternalAccessTokenAccountLifecycleListener(
      ExternalAccessTokenLapseService lapses, UserRepository users) {
    this.lapses = lapses;
    this.users = users;
  }

  /**
   * A deleted provider ends the tokens of its accounts for good, so a provider created later with
   * the same issuer does not bring them back.
   */
  @EventListener
  public void onProviderDeleted(OidcProviderDeletedEvent event) {
    int ended = 0;
    for (User user : users.findByNormalizedIssuer(OidcIssuerUris.normalize(event.issuerUri()))) {
      ended += lapses.endTokensOfAccount(user, event.actorUserId());
    }
    if (ended > 0) {
      log.info("External access tokens: {} token(s) ended with their identity provider", ended);
    }
  }

  @EventListener
  public void onSessionsEnded(LocalAccountSessionsEndedEvent event) {
    int ended = lapses.endTokensOfAccount(event.user(), event.actorUserId());
    if (ended > 0) {
      log.info(
          "External access tokens: {} token(s) of account {} ended with its sessions ({})",
          ended,
          event.user().getId(),
          event.cause());
    }
  }

  @EventListener
  public void onAccessEnded(LocalAccountAccessEndedEvent event) {
    int ended = lapses.endTokensOfAccount(event.user(), event.actorUserId());
    if (ended > 0) {
      log.info(
          "External access tokens: {} token(s) of account {} ended with its access",
          ended,
          event.user().getId());
    }
  }
}
