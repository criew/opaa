package io.opaa.account;

import io.opaa.account.LocalActionTokenService.IssuedActionToken;
import io.opaa.api.types.AuditEventType;
import io.opaa.api.types.AuditObjectType;
import io.opaa.api.types.AuditOutcome;
import io.opaa.api.types.AuditSubjectKind;
import io.opaa.api.types.LocalAccountState;
import io.opaa.api.types.LockReason;
import io.opaa.audit.AuditEvent;
import io.opaa.audit.AuditEventRecorder;
import io.opaa.auth.AuditorRoles;
import io.opaa.auth.LocalAccountAccess;
import io.opaa.auth.LocalCredentials;
import io.opaa.auth.LocalCredentialsRepository;
import io.opaa.auth.LocalIssuer;
import io.opaa.auth.User;
import io.opaa.auth.UserRepository;
import io.opaa.common.ConflictException;
import io.opaa.organization.Organization;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The self-service account writes (ADR-0033, Entscheidungen 3, 11, 13), one transaction each:
 * registration ({@code users} plus {@code local_credentials}) and self-requested reset links. The
 * link mail goes to the outbox in the same transaction (ADR-0053, Entscheidung 11). Registration is
 * audited under {@code local-auth} with the account as pseudonym, never with address or name.
 */
@Service
public class LocalSelfServiceAccountService {

  public static final Duration VERIFY_EMAIL_TTL = Duration.ofHours(24);
  public static final String CREATED_REASON = "Selbstregistrierung";

  /** A registered account with the one secret to mail: the verification link. */
  public record Registered(
      User user, LocalCredentials credentials, IssuedActionToken verification) {
    @Override
    public String toString() {
      return "Registered[user=" + user.getId() + "]";
    }
  }

  /** A self-requested reset link of an eligible account. */
  public record ResetLink(User user, IssuedActionToken token) {
    @Override
    public String toString() {
      return "ResetLink[user=" + user.getId() + "]";
    }
  }

  private final UserRepository users;
  private final LocalCredentialsRepository credentials;
  private final LocalAuthSettingsRepository settings;
  private final LocalActionTokenService actionTokens;
  private final AuditEventRecorder audit;
  private final LocalAccountMailer mailer;
  private final Clock clock;

  private final AuditorRoles auditorRoles;

  public LocalSelfServiceAccountService(
      UserRepository users,
      LocalCredentialsRepository credentials,
      LocalAuthSettingsRepository settings,
      LocalActionTokenService actionTokens,
      AuditEventRecorder audit,
      LocalAccountMailer mailer,
      AuditorRoles auditorRoles,
      Clock clock) {
    this.auditorRoles = auditorRoles;
    this.users = users;
    this.credentials = credentials;
    this.settings = settings;
    this.actionTokens = actionTokens;
    this.audit = audit;
    this.mailer = mailer;
    this.clock = clock;
  }

  /**
   * Creates an account for a validated address: no password, address as display name, role {@code
   * USER}, mandatory expiry, unconfirmed. A taken address throws {@link ConflictException} ({@code
   * EMAIL_TAKEN}), a lost race the unique index's {@code DataIntegrityViolationException}; the caller
   * treats both silently. A still unconfirmed self-registration gets a fresh verification link instead.
   * No personal space is provisioned here.
   */
  @Transactional
  public Registered register(String email) {
    Instant now = clock.instant();
    Optional<User> existing = users.findByIssuerAndEmailIgnoreCase(LocalIssuer.URN, email);
    if (existing.isPresent()) {
      Registered again =
          pendingRegistration(existing.get(), now).orElseThrow(LocalUserService::addressTaken);
      mailer.sendRegistrationVerification(again.user(), again.verification());
      return again;
    }
    User user = User.localAccount(email, provisionalName(email));
    user.setOrganizationId(Organization.DEFAULT_ID);
    user.setLastLoginAt(null);
    user = users.saveAndFlush(user);
    LocalCredentials row = new LocalCredentials(user.getId(), CREATED_REASON, now);
    Instant expiresAt = now.plus(Duration.ofDays(policy().defaultExpiryDays()));
    row.setExpiresAt(expiresAt, now);
    row = credentials.save(row);
    IssuedActionToken verification =
        actionTokens.issue(user.getId(), ActionTokenPurpose.VERIFY_EMAIL, VERIFY_EMAIL_TTL);
    UUID pseudonym = audit.pseudonymFor(user.getId(), user.getOrganizationId());
    audit.recordSystemProcessAction(
        AuditEvent.builder()
            .organizationId(user.getOrganizationId())
            .actorRef(LocalRefreshTokenService.SYSTEM_ACTOR)
            .type(AuditEventType.LOCAL_USER_REGISTERED)
            .object(AuditObjectType.USER_ACCOUNT, pseudonym, null)
            .subject(AuditSubjectKind.USER, user.getId())
            .after(Map.of("expiresAt", expiresAt.toString()))
            .outcome(AuditOutcome.SUCCESS)
            .build());
    mailer.sendRegistrationVerification(user, verification);
    return new Registered(user, row, verification);
  }

  /** The address, cut to the column width of {@code users.display_name}, until the confirmation. */
  private static String provisionalName(String email) {
    return email.length() <= LocalSelfServiceService.DISPLAY_NAME_MAX_LENGTH
        ? email
        : email.substring(0, LocalSelfServiceService.DISPLAY_NAME_MAX_LENGTH);
  }

  /** The account again with a fresh verification link, if it is a self-registration still open. */
  private Optional<Registered> pendingRegistration(User user, Instant now) {
    return credentials
        .findById(user.getId())
        .filter(
            row ->
                row.getEmailVerifiedAt() == null
                    && CREATED_REASON.equals(row.getCreatedReason())
                    && LocalAccountAccess.mayRedeemLink(row, now))
        .map(
            row ->
                new Registered(
                    user,
                    row,
                    actionTokens.issue(
                        user.getId(), ActionTokenPurpose.VERIFY_EMAIL, VERIFY_EMAIL_TTL)));
  }

  /**
   * A fresh {@code RESET_PASSWORD} link ({@code reset_token_ttl_minutes}; it voids older ones) for
   * the local account under {@code email} - only for an {@code ACTIVE} account or one in a
   * failed-login lockout (ADR-0033, Entscheidung 9); every other state and an unknown address yield
   * empty. The reset mail is queued with the link. Nothing else changes: sessions end when the link
   * is redeemed, not when it is asked for.
   */
  @Transactional
  public Optional<ResetLink> issueResetLinkFor(String email) {
    Instant now = clock.instant();
    Optional<User> user = users.findByIssuerAndEmailIgnoreCase(LocalIssuer.URN, email.trim());
    if (user.isEmpty()) {
      return Optional.empty();
    }
    Optional<LocalCredentials> row = credentials.findById(user.get().getId());
    if (row.isEmpty() || !isEligibleForReset(row.get(), now)) {
      return Optional.empty();
    }
    // the link would travel through SMTP settings and templates the system administration
    // controls; an auditor account, or one with an open request, is answered like an unknown one
    if (auditorRoles.isAuditorOrRequested(user.get())) {
      return Optional.empty();
    }
    IssuedActionToken token =
        actionTokens.issue(
            user.get().getId(),
            ActionTokenPurpose.RESET_PASSWORD,
            Duration.ofMinutes(policy().resetTokenTtlMinutes()));
    mailer.sendPasswordReset(user.get(), token);
    return Optional.of(new ResetLink(user.get(), token));
  }

  private static boolean isEligibleForReset(LocalCredentials row, Instant now) {
    LocalAccountState state = row.state(now);
    return state == LocalAccountState.ACTIVE
        || (state == LocalAccountState.LOCKED && row.getLockedReason() == LockReason.FAILED_LOGINS);
  }

  private LocalAuthSettings.Values policy() {
    return settings
        .findSingleton()
        .map(LocalAuthSettings::values)
        .orElseGet(LocalAuthSettings.Values::defaults);
  }
}
