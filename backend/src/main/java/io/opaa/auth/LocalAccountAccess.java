package io.opaa.auth;

import io.opaa.api.types.LocalAccountState;
import io.opaa.api.types.LockReason;
import io.opaa.api.types.SystemRole;
import io.opaa.auth.AccountUsability.State;
import java.time.Instant;

/**
 * Who may use the local sign-in right now (ADR-0033, Entscheidungen 3 and 4), shared by login,
 * refresh, token validator and {@link AccountUsability}: {@code ACTIVE} by {@link
 * LocalCredentials#isLoginCapable} (never by {@code locked_at}), and with management off only a
 * local {@code SYSTEM_ADMIN}. The caller must already have established that the account is local.
 */
public final class LocalAccountAccess {

  private LocalAccountAccess() {}

  public static boolean isLoginCapable(LocalCredentials credentials, Instant now) {
    return credentials.isLoginCapable(now);
  }

  /**
   * Whether a single-use link of the account may still be redeemed (ADR-0033, Entscheidungen 9,
   * 11): not after an admin or inactivity lock nor after expiry; a failed-login lockout does not
   * block. The expiry is checked before the derived state, which lets a lockout outrank {@code
   * EXPIRED}.
   */
  public static boolean mayRedeemLink(LocalCredentials credentials, Instant now) {
    Instant expiresAt = credentials.getExpiresAt();
    if (expiresAt != null && !expiresAt.isAfter(now)) {
      return false;
    }
    LocalAccountState state = credentials.state(now);
    return state != LocalAccountState.LOCKED
        || credentials.getLockedReason() == LockReason.FAILED_LOGINS;
  }

  /**
   * The local half of {@link AccountUsability}: an expiry is read before the lock, which would
   * otherwise hide it; a failed-login lockout ends by itself, and a lock for inactivity is an
   * absence that rests - neither is a deactivation.
   */
  public static State usability(LocalCredentials credentials, Instant now) {
    Instant expiresAt = credentials.getExpiresAt();
    if (expiresAt != null && !expiresAt.isAfter(now)) {
      return State.DEACTIVATED;
    }
    if (isLoginCapable(credentials, now)) {
      return State.USABLE;
    }
    if (credentials.state(now) == LocalAccountState.INVITED) {
      return State.INVITED;
    }
    LockReason reason = credentials.getLockedReason();
    if (reason == LockReason.FAILED_LOGINS) {
      return State.LOCKED_OUT;
    }
    return reason == LockReason.INACTIVITY ? State.DORMANT_INACTIVE : State.DEACTIVATED;
  }

  /**
   * Whether the switch of the local management (Entscheidung 4) lets this account through. Only
   * meaningful for a local account - the caller must have established that beforehand, because a
   * handed-over one would be refused here for a switch that does not govern it.
   */
  public static boolean passesManagementSwitch(OidcProviderRegistry registry, User user) {
    return passesManagementSwitch(registry.localAccountsEnabled(), user);
  }

  /** The same rule with the switch already read. */
  public static boolean passesManagementSwitch(boolean localAccountsEnabled, User user) {
    return localAccountsEnabled || user.getSystemRole() == SystemRole.SYSTEM_ADMIN;
  }
}
