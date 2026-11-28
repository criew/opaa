package io.opaa.auth;

import jakarta.annotation.PostConstruct;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/**
 * Refuses to start when no authentication profile is active: without {@code
 * io.opaa.account.OidcSecurityConfig} or {@link DevSecurityConfig} nothing guards {@code /api/**},
 * since the unconditional push-intake chain ({@link PushIntakeSecurityConfig}) already disables
 * Spring Boot's default security, and the application would start open.
 */
@Configuration
@Profile("!oidc & !dev")
public class AuthProfileGuard {

  @PostConstruct
  void rejectMissingAuthProfile() {
    throw new IllegalStateException(
        """
        No authentication profile is active. Set SPRING_PROFILES_ACTIVE to include either \
        "oidc" (production) or "dev" (local development and tests). See docs/handbuch/betrieb/authentifizierung.md.""");
  }
}
