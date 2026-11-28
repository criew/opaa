package io.opaa.account;

import io.opaa.api.types.AuditEventType;
import io.opaa.api.types.AuditObjectType;
import io.opaa.api.types.AuditOutcome;
import io.opaa.api.types.AuditSubjectKind;
import io.opaa.api.types.LocalAccountState;
import io.opaa.api.types.LockReason;
import io.opaa.audit.AuditEvent;
import io.opaa.audit.AuditEventRecorder;
import io.opaa.auth.LocalCredentials;
import io.opaa.auth.LocalCredentialsRepository;
import io.opaa.auth.User;
import io.opaa.observability.AuthMetrics;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * The lockout after failed sign-ins (ADR-0033, Entscheidungen 9, 13; ADR-0060, Entscheidung 17): at
 * the threshold of {@link LocalAuthSettingsService#lockoutPolicy()} the account is locked for the
 * duration in force ({@code FAILED_LOGINS}), audited once, metered, counter reset; never re-locked
 * or extended. Decided under {@code LocalLoginService}'s row lock. No mail or session revocation; a
 * changed rule moves no running lockout.
 */
@Component
public class LocalAccountLockoutListener implements LocalLoginAttemptListener {

  private static final Logger log = LoggerFactory.getLogger(LocalAccountLockoutListener.class);

  private final LocalCredentialsRepository credentials;
  private final LocalAuthSettingsService settings;
  private final AuditEventRecorder audit;
  private final AuthMetrics metrics;

  public LocalAccountLockoutListener(
      LocalCredentialsRepository credentials,
      LocalAuthSettingsService settings,
      AuditEventRecorder audit,
      AuthMetrics metrics) {
    this.credentials = credentials;
    this.settings = settings;
    this.audit = audit;
    this.metrics = metrics;
  }

  @Override
  public void onLoginSucceeded(User user, LocalCredentials row, Instant now) {
    // the counter was reset by the service; nothing to do here
  }

  @Override
  public void onPasswordRejected(User user, LocalCredentials row, Instant now) {
    if (row.state(now) == LocalAccountState.LOCKED) {
      return;
    }
    LocalLockoutPolicy policy = settings.lockoutPolicy();
    if (row.getFailedLoginAttempts() < policy.maxAttempts()) {
      return;
    }
    Instant lockoutUntil = now.plus(policy.duration());
    row.recordLockoutUntil(lockoutUntil, now);
    credentials.save(row);
    metrics.recordAccountLockedAfterFailedLogins();
    log.warn(
        "Local account {} locked until {} after too many failed sign-ins ({})",
        user.getId(),
        lockoutUntil,
        policy.duration());
    UUID pseudonym = audit.pseudonymFor(user.getId(), user.getOrganizationId());
    audit.recordSystemProcessAction(
        AuditEvent.builder()
            .organizationId(user.getOrganizationId())
            .actorRef(LocalRefreshTokenService.SYSTEM_ACTOR)
            .type(AuditEventType.LOCAL_ACCOUNT_LOCKED_AFTER_FAILED_LOGINS)
            .object(AuditObjectType.USER_ACCOUNT, pseudonym, null)
            .subject(AuditSubjectKind.USER, user.getId())
            .after(
                Map.of(
                    "lockedReason",
                    LockReason.FAILED_LOGINS.name(),
                    "lockoutUntil",
                    lockoutUntil.toString()))
            .outcome(AuditOutcome.SUCCESS)
            .build());
  }
}
