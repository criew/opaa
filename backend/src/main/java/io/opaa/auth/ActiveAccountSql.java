package io.opaa.auth;

/**
 * The SQL sibling of {@code io.opaa.account.AccountActivityService#activeAmong} for counting, held
 * together by a parity test. {@link #PREDICATE} expects {@code users} as alias {@code u} and {@code
 * :now} from the caller's {@link java.time.Clock}, never the database clock.
 */
public final class ActiveAccountSql {

  /**
   * Directory lock plus, for a local account, the derived credential state {@code
   * LocalCredentials#isLoginCapable} answers: no lock in force, no reached expiry, password set and
   * address confirmed. A FAILED_LOGINS lock ends by itself with {@code lockout_until}; every other
   * lock lasts until it is taken back.
   */
  public static final String PREDICATE =
      """
      u.directory_locked_at IS NULL
        AND (u.issuer <> '"""
          + LocalIssuer.URN
          + """
      '
             OR EXISTS (SELECT 1 FROM local_credentials c
                         WHERE c.user_id = u.id
                           AND c.password_hash IS NOT NULL
                           AND c.email_verified_at IS NOT NULL
                           AND (c.expires_at IS NULL OR c.expires_at > :now)
                           AND (CASE WHEN c.locked_reason = 'FAILED_LOGINS'
                                     THEN c.lockout_until IS NULL OR c.lockout_until <= :now
                                     ELSE c.locked_at IS NULL END)))
      """;

  private ActiveAccountSql() {}
}
