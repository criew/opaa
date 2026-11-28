package io.opaa.account;

import io.opaa.auth.CurrentUser;
import io.opaa.auth.User;
import java.util.Objects;

/**
 * Published inside the transaction of a local account's deletion, after its checks and before the
 * {@code users} row goes; each listener removes what the account holds in its package. Listeners
 * run in that transaction: an exception fails the deletion. They are independent; the order below
 * only keeps the audit entries stable.
 */
public record LocalAccountDeletionEvent(CurrentUser actor, User user) {

  /** The diagnostic impersonation grants the account issued are revoked first. */
  public static final int IMPERSONATION_GRANTS_ORDER = 100;

  /** The personal spaces go after the grants, audited as a space deletion. */
  public static final int PERSONAL_SPACES_ORDER = 200;

  public LocalAccountDeletionEvent {
    Objects.requireNonNull(actor, "actor");
    Objects.requireNonNull(user, "user");
  }
}
