package io.opaa.directory.sync;

import java.util.Objects;

/**
 * One account as the directory reports it for a single synchronisation snapshot (ADR-0036
 * Entscheidung 3).
 *
 * @param subject the OIDC {@code subject}, matched against {@code User.subject} in the organization
 *     and the provider's issuer; unmatched subjects are skipped
 * @param enabled whether the directory lets this account sign in; a disabled or no longer reported
 *     account is locked by the next run
 */
public record DirectoryAccount(String subject, boolean enabled) {

  public DirectoryAccount {
    Objects.requireNonNull(subject, "subject must not be null");
  }
}
