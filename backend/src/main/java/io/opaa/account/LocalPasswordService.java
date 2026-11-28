package io.opaa.account;

import io.opaa.api.types.AuditEventType;
import io.opaa.api.types.AuditObjectType;
import io.opaa.api.types.AuditOutcome;
import io.opaa.api.types.AuditSubjectKind;
import io.opaa.api.types.LockReason;
import io.opaa.audit.AuditEvent;
import io.opaa.audit.AuditEventRecorder;
import io.opaa.auth.LocalAccountAccess;
import io.opaa.auth.LocalCredentials;
import io.opaa.auth.LocalCredentialsRepository;
import io.opaa.auth.LocalIssuer;
import io.opaa.auth.User;
import io.opaa.auth.UserRepository;
import io.opaa.common.ConflictException;
import io.opaa.common.FieldValidationException;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The person's own password writes (ADR-0033, Entscheidungen 8, 9 and 11): change with the current
 * password, or set via invitation, reset or verification link. Each checks {@link PasswordPolicy},
 * replaces the hash, clears a forced change, invalidates all access tokens, revokes every refresh
 * family ({@code PASSWORD_CHANGED}) and publishes {@link LocalAccountSessionsEndedEvent} - in one
 * transaction, so a failure rolls back the new hash and a policy refusal keeps the link open.
 */
@Service
public class LocalPasswordService {

  static final String WRONG_PASSWORD = "WRONG_PASSWORD";

  private final LocalCredentialsRepository credentials;
  private final UserRepository users;
  private final LocalActionTokenService actionTokens;
  private final PasswordEncoder passwordEncoder;
  private final PasswordPolicy policy;
  private final LocalTokenRevocationService revocation;
  private final LocalRefreshTokenService refreshTokens;
  private final AuditEventRecorder audit;
  private final ApplicationEventPublisher events;
  private final Clock clock;

  public LocalPasswordService(
      LocalCredentialsRepository credentials,
      UserRepository users,
      LocalActionTokenService actionTokens,
      PasswordEncoder passwordEncoder,
      PasswordPolicy policy,
      LocalTokenRevocationService revocation,
      LocalRefreshTokenService refreshTokens,
      AuditEventRecorder audit,
      ApplicationEventPublisher events,
      Clock clock) {
    this.credentials = credentials;
    this.users = users;
    this.actionTokens = actionTokens;
    this.passwordEncoder = passwordEncoder;
    this.policy = policy;
    this.revocation = revocation;
    this.refreshTokens = refreshTokens;
    this.audit = audit;
    this.events = events;
    this.clock = clock;
  }

  /**
   * @return the credentials after the change (detached); their session generation is the one the
   *     replacement access token is minted with
   */
  @Transactional
  public LocalCredentials changePassword(User user, String currentPassword, String newPassword) {
    LocalCredentials row =
        credentials
            .findById(user.getId())
            .orElseThrow(
                () ->
                    new ConflictException(
                        "Das Passwort kann nur für ein lokales Konto geändert werden."));
    if (row.getPasswordHash() == null
        || !passwordEncoder.matches(currentPassword, row.getPasswordHash())) {
      throw FieldValidationException.of(
          "currentPassword", WRONG_PASSWORD, "Das aktuelle Passwort ist falsch.");
    }
    policy.require("newPassword", newPassword, user.getEmail());
    Instant now = clock.instant();
    row.setPasswordHash(passwordEncoder.encode(newPassword), now);
    row.clearPasswordChangeRequirement(now);
    credentials.save(row);
    revocation.endAllSessions(user.getId());
    refreshTokens.revokeAllForUser(user.getId(), RevocationReason.PASSWORD_CHANGED);
    credentials.flush();
    events.publishEvent(
        LocalAccountSessionsEndedEvent.by(user, RevocationReason.PASSWORD_CHANGED, user.getId()));
    record(user, AuditEventType.LOCAL_PASSWORD_CHANGED, null);
    return credentials.findById(user.getId()).orElse(row);
  }

  /**
   * Redeems a {@code SET_PASSWORD} (invitation) or {@code RESET_PASSWORD} link exactly once and
   * sets the password. Every refusal is the same {@link LocalActionTokenService#invalidToken},
   * including an account that may no longer redeem ({@link LocalAccountAccess#mayRedeemLink}). An
   * invitation link confirms the address, a reset link does not. Audited as {@code
   * LOCAL_PASSWORD_SET}.
   */
  @Transactional
  public User setPasswordByLink(String rawToken, String newPassword) {
    Instant now = clock.instant();
    LocalActionToken token =
        actionTokens
            .redeem(rawToken, ActionTokenPurpose.SET_PASSWORD)
            .or(() -> actionTokens.redeem(rawToken, ActionTokenPurpose.RESET_PASSWORD))
            .orElseThrow(LocalActionTokenService::invalidToken);
    User user = linkOwner(token);
    LocalCredentials row = redeemableCredentials(user, now);
    policy.require("newPassword", newPassword, user.getEmail());
    writePassword(user, row, token.getPurpose(), newPassword, now);
    record(user, AuditEventType.LOCAL_PASSWORD_SET, Map.of("purpose", token.getPurpose().name()));
    return user;
  }

  /**
   * Completes a self-registration with its {@code VERIFY_EMAIL} link - exactly once (ADR-0033,
   * Entscheidung 11): confirms the address and sets the name and the password chosen now. The
   * provisional name and any hash stored before are replaced, so whoever registered the address
   * first decides neither. An account whose address is already confirmed refuses the link like any
   * other invalid one; further refusals as in {@link #setPasswordByLink}.
   */
  @Transactional
  public User confirmRegistration(String rawToken, String displayName, String newPassword) {
    Instant now = clock.instant();
    LocalActionToken token =
        actionTokens
            .redeem(rawToken, ActionTokenPurpose.VERIFY_EMAIL)
            .orElseThrow(LocalActionTokenService::invalidToken);
    User user = linkOwner(token);
    LocalCredentials row = redeemableCredentials(user, now);
    if (row.getEmailVerifiedAt() != null) {
      throw LocalActionTokenService.invalidToken();
    }
    String name =
        LocalUserService.requireText(
            "displayName", displayName, LocalSelfServiceService.DISPLAY_NAME_MAX_LENGTH);
    policy.require("newPassword", newPassword, user.getEmail());
    user.setDisplayName(name);
    users.save(user);
    writePassword(user, row, token.getPurpose(), newPassword, now);
    return user;
  }

  private User linkOwner(LocalActionToken token) {
    return users
        .findById(token.getUserId())
        .filter(found -> LocalIssuer.URN.equals(found.getIssuer()))
        .orElseThrow(LocalActionTokenService::invalidToken);
  }

  private LocalCredentials redeemableCredentials(User user, Instant now) {
    return credentials
        .findById(user.getId())
        .filter(found -> LocalAccountAccess.mayRedeemLink(found, now))
        .orElseThrow(LocalActionTokenService::invalidToken);
  }

  /**
   * The password write of a redeemed link, after every check (a refusal throws before, keeping the
   * link open): replaces the hash, clears a forced change, confirms the address unless reset, lifts
   * a failed-login lockout, consumes other password links and ends every session ({@link
   * LocalAccountSessionsEndedEvent}). The verification link is consumed only once the address
   * counts as confirmed.
   */
  private void writePassword(
      User user,
      LocalCredentials row,
      ActionTokenPurpose purpose,
      String newPassword,
      Instant now) {
    row.setPasswordHash(passwordEncoder.encode(newPassword), now);
    row.clearPasswordChangeRequirement(now);
    if (purpose != ActionTokenPurpose.RESET_PASSWORD && row.getEmailVerifiedAt() == null) {
      row.markEmailVerified(now);
    }
    if (row.getLockedReason() == LockReason.FAILED_LOGINS) {
      row.unlock(now);
    } else {
      row.resetFailedLoginAttempts(now);
    }
    credentials.save(row);
    revocation.endAllSessions(user.getId());
    actionTokens.consumeOpen(user.getId(), ActionTokenPurpose.SET_PASSWORD);
    actionTokens.consumeOpen(user.getId(), ActionTokenPurpose.RESET_PASSWORD);
    if (row.getEmailVerifiedAt() != null) {
      actionTokens.consumeOpen(user.getId(), ActionTokenPurpose.VERIFY_EMAIL);
    }
    refreshTokens.revokeAllForUser(user.getId(), RevocationReason.PASSWORD_CHANGED);
    credentials.flush();
    events.publishEvent(
        LocalAccountSessionsEndedEvent.by(user, RevocationReason.PASSWORD_CHANGED, user.getId()));
  }

  private void record(User user, AuditEventType type, Map<String, Object> after) {
    UUID pseudonym = audit.pseudonymFor(user.getId(), user.getOrganizationId());
    audit.recordUserActionOnSubject(
        AuditEvent.builder()
            .organizationId(user.getOrganizationId())
            .actor(user.getId())
            .type(type)
            .object(AuditObjectType.USER_ACCOUNT, pseudonym, null)
            .subject(AuditSubjectKind.USER, user.getId())
            .after(after)
            .outcome(AuditOutcome.SUCCESS)
            .build());
  }
}
