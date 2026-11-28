package io.opaa.account;

import io.opaa.auth.User;
import java.util.Objects;
import java.util.UUID;

/**
 * Published inside the transaction of an act that takes a person's access away (lock by admin,
 * inactivity run or directory run; redeemed handover). Listeners end every merkmal that would outlive
 * the act, in the publisher's transaction. Exactly one of {@code actorUserId} and {@code systemActor}
 * is set.
 */
public record LocalAccountAccessEndedEvent(User user, UUID actorUserId, String systemActor) {

  public LocalAccountAccessEndedEvent {
    Objects.requireNonNull(user, "user");
    if ((actorUserId == null) == (systemActor == null)) {
      throw new IllegalArgumentException("exactly one of actorUserId and systemActor is set");
    }
  }

  /** The act of an administrator or of the person themselves (a redeemed handover). */
  public static LocalAccountAccessEndedEvent by(User user, UUID actorUserId) {
    return new LocalAccountAccessEndedEvent(user, Objects.requireNonNull(actorUserId), null);
  }

  /** The act of a system process - the daily inactivity run, or a directory synchronisation run. */
  public static LocalAccountAccessEndedEvent bySystem(User user, String systemActor) {
    return new LocalAccountAccessEndedEvent(user, null, Objects.requireNonNull(systemActor));
  }
}
