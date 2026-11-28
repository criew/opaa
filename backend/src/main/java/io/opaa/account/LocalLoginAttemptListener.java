package io.opaa.account;

import io.opaa.auth.LocalCredentials;
import io.opaa.auth.User;
import java.time.Instant;

/**
 * Extension point of {@link LocalLoginService} around a sign-in (lockout, bootstrap sign-in event).
 * Every bean is called in registration order with the credentials read under the account's row lock
 * (re-read after a rejected password's counter update); a listener must not {@code save()} that row
 * after its own bulk updates.
 */
public interface LocalLoginAttemptListener {

  /**
   * The password was verified and the account was {@code ACTIVE}; the sign-in proceeds. Called
   * after the deciding transaction has committed, without the row lock, with the row as read under
   * it.
   */
  void onLoginSucceeded(User user, LocalCredentials credentials, Instant now);

  /**
   * A known account presented a wrong password; the failed-login counter has already been
   * incremented. Called inside the transaction that holds the account's row lock, so no parallel
   * attempt is decided until it returns. Not called for unknown addresses, not while the account is
   * locked, and not for a correct password refused for another reason (locked, expired, invited,
   * management off).
   */
  void onPasswordRejected(User user, LocalCredentials credentials, Instant now);
}
