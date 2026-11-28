package io.opaa.account;

import io.opaa.ratelimit.SelfServiceEndpointAvailability;

/**
 * Whether the two switchable self-service flows exist right now (ADR-0033, Entscheidung 11), as
 * published by {@code GET /api/v1/auth/config}. Asked by {@code OidcSecurityConfig} and {@code
 * RateLimitConfiguration} before any handler, so a switched-off flow answers like an unknown route.
 * {@link #NONE} applies where the bean is absent and reports both absent.
 */
public interface LocalSelfServiceAvailability extends SelfServiceEndpointAvailability {

  /** Neither flow exists; both paths are then authenticated like any other unknown route. */
  LocalSelfServiceAvailability NONE =
      new LocalSelfServiceAvailability() {

        @Override
        public boolean isPasswordResetAvailable() {
          return false;
        }

        @Override
        public boolean isSelfRegistrationAvailable() {
          return false;
        }
      };
}
