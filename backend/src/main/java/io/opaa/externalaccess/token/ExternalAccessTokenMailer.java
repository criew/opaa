package io.opaa.externalaccess.token;

import io.opaa.auth.User;
import io.opaa.compliance.DataFlow;
import io.opaa.mail.MailService;
import io.opaa.mail.MailTemplateKey;
import java.time.Clock;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * The two mails to a token's owner: issuance notice and expiry reminder, via the mail machinery of
 * ADR-0033, so SMTP off turns them off and nothing else. The token's name is included on purpose.
 */
@DataFlow("mail")
@Component
public class ExternalAccessTokenMailer {

  private static final DateTimeFormatter DATE =
      DateTimeFormatter.ofPattern("dd.MM.yyyy", Locale.GERMANY);

  private static final DateTimeFormatter DATE_TIME =
      DateTimeFormatter.ofPattern("dd.MM.yyyy 'um' HH:mm 'Uhr'", Locale.GERMANY);

  private final MailService mail;
  private final Clock clock;

  public ExternalAccessTokenMailer(MailService mail, Clock clock) {
    this.mail = mail;
    this.clock = clock;
  }

  /**
   * The notice that a token was issued for {@code owner} - the trace a taken-over session leaves
   * with the person. Queued in the issuing transaction, so a refused issuance sends nothing.
   */
  public void sendIssued(User owner, String tokenName, Instant issuedAt) {
    mail.enqueue(
        MailTemplateKey.EXTERNAL_ACCESS_TOKEN_ISSUED,
        Locale.GERMAN,
        owner.getEmail(),
        Map.of(
            "displayName",
            owner.getDisplayName() == null ? "" : owner.getDisplayName(),
            "tokenName",
            tokenName,
            "occurredAtHuman",
            "am " + DATE_TIME.format(issuedAt.atZone(clock.getZone()))));
  }

  /** Queued to the mail outbox, in the caller's transaction when there is one. */
  public void sendExpiring(User owner, String tokenName, Instant expiresAt) {
    mail.enqueue(
        MailTemplateKey.EXTERNAL_ACCESS_TOKEN_EXPIRING,
        Locale.GERMAN,
        owner.getEmail(),
        Map.of(
            "displayName",
            owner.getDisplayName() == null ? "" : owner.getDisplayName(),
            "tokenName",
            tokenName,
            "expiresAtHuman",
            "am " + DATE.format(expiresAt.atZone(clock.getZone()))));
  }
}
