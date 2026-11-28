package io.opaa.account;

import io.opaa.auth.User;
import java.util.Objects;
import java.util.UUID;

/**
 * Published inside the transaction of an act that ends every session of a local account (own or
 * admin password change/reset, refresh replay; {@code cause}); the account stays usable. Listeners
 * run in that transaction and end what a session created. The publisher flushes {@code
 * local_credentials} first, serialising against {@link
 * LocalTokenRevocationService#sessionEndedSince}. Exactly one of {@code actorUserId} and {@code
 * systemActor} is set.
 */
public record LocalAccountSessionsEndedEvent(
    User user, RevocationReason cause, UUID actorUserId, String systemActor) {

  public LocalAccountSessionsEndedEvent {
    Objects.requireNonNull(user, "user");
    Objects.requireNonNull(cause, "cause");
    if ((actorUserId == null) == (systemActor == null)) {
      throw new IllegalArgumentException("exactly one of actorUserId and systemActor is set");
    }
  }

  /** The act of the person themselves or of an administrator. */
  public static LocalAccountSessionsEndedEvent by(
      User user, RevocationReason cause, UUID actorUserId) {
    return new LocalAccountSessionsEndedEvent(
        user, cause, Objects.requireNonNull(actorUserId), null);
  }

  /** The act of a system process - the replay detection, or the start-up reset. */
  public static LocalAccountSessionsEndedEvent bySystem(
      User user, RevocationReason cause, String systemActor) {
    return new LocalAccountSessionsEndedEvent(
        user, cause, null, Objects.requireNonNull(systemActor));
  }
}
