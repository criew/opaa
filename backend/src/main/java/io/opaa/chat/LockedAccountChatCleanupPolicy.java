package io.opaa.chat;

import java.time.Duration;

/**
 * Deletion of the chats of an administratively locked local account. The period has a floor, so an
 * erroneous lock always has weeks to be noticed.
 *
 * @param enabled off keeps every chat and restarts every period once switched on again
 * @param deleteAfterDays {@value #MIN_DELETE_AFTER_DAYS} to {@value #MAX_DELETE_AFTER_DAYS}
 */
public record LockedAccountChatCleanupPolicy(boolean enabled, int deleteAfterDays) {

  public static final int MIN_DELETE_AFTER_DAYS = 90;
  public static final int MAX_DELETE_AFTER_DAYS = 3650;

  /** The policy in force while the administration set none. */
  public static final LockedAccountChatCleanupPolicy FACTORY_DEFAULTS =
      new LockedAccountChatCleanupPolicy(true, 365);

  public LockedAccountChatCleanupPolicy {
    if (deleteAfterDays < MIN_DELETE_AFTER_DAYS || deleteAfterDays > MAX_DELETE_AFTER_DAYS) {
      throw new IllegalArgumentException(
          "deleteAfterDays must lie between "
              + MIN_DELETE_AFTER_DAYS
              + " and "
              + MAX_DELETE_AFTER_DAYS
              + ", got "
              + deleteAfterDays);
    }
  }

  public Duration period() {
    return Duration.ofDays(deleteAfterDays);
  }
}
