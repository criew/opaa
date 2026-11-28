package io.opaa.externalaccess.token;

import io.opaa.account.LocalAccountMaintenanceStep;
import io.opaa.auth.User;
import io.opaa.auth.UserRepository;
import io.opaa.common.ConditionalOnFeature;
import io.opaa.common.Feature;
import io.opaa.externalaccess.ExternalAccessSettingsService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Reminder before a token expires (ADR-0035): a mail per live token expiring on the calendar day
 * {@code n} days after the run, per configured lead (default 14 and 3), computed in the run's zone.
 * Claimed in {@code expiry_reminded_days} in the mail-queuing transaction, so a run on another
 * instance finds it claimed; a missed day is a reminder not sent, never one sent twice.
 */
@ConditionalOnFeature(Feature.EXTERNAL_ACCESS)
@Component
@Order(41)
public class ExternalAccessTokenExpiryReminderStep implements LocalAccountMaintenanceStep {

  /** The two lead times the specification names, in descending order. */
  static final List<Integer> LEAD_DAYS = List.of(14, 3);

  private static final Logger log =
      LoggerFactory.getLogger(ExternalAccessTokenExpiryReminderStep.class);

  private final ExternalAccessTokenRepository tokens;
  private final UserRepository users;
  private final ExternalAccessTokenMailer mailer;
  private final ExternalAccessSettingsService settings;
  private final TransactionOperations transactions;
  private final ZoneId zone;

  @Autowired
  public ExternalAccessTokenExpiryReminderStep(
      ExternalAccessTokenRepository tokens,
      UserRepository users,
      ExternalAccessTokenMailer mailer,
      ExternalAccessSettingsService settings,
      PlatformTransactionManager transactionManager,
      Clock clock) {
    this(
        tokens,
        users,
        mailer,
        settings,
        new TransactionTemplate(transactionManager),
        clock.getZone());
  }

  ExternalAccessTokenExpiryReminderStep(
      ExternalAccessTokenRepository tokens,
      UserRepository users,
      ExternalAccessTokenMailer mailer,
      ExternalAccessSettingsService settings,
      TransactionOperations transactions,
      ZoneId zone) {
    this.tokens = tokens;
    this.users = users;
    this.mailer = mailer;
    this.settings = settings;
    this.transactions = transactions;
    this.zone = zone;
  }

  private record Due(ExternalAccessToken token, int leadDays) {}

  @Override
  public String name() {
    return "external-access-token-expiry-reminder";
  }

  @Override
  public void run(Instant now) {
    if (!settings.isEnabled()) {
      // A closed channel needs no reminder: the token it warns about cannot be used either way,
      // and "Ihr Zugangstoken läuft ab" would be an odd thing to read while the channel is off.
      return;
    }
    Map<UUID, List<Due>> due = new LinkedHashMap<>();
    for (int leadDays : LEAD_DAYS) {
      LocalDate day = LocalDate.ofInstant(now, zone).plusDays(leadDays);
      List<ExternalAccessToken> expiring =
          tokens.findExpiringBetween(
              day.atStartOfDay(zone).toInstant(), day.plusDays(1).atStartOfDay(zone).toInstant());
      for (ExternalAccessToken token : expiring) {
        due.computeIfAbsent(token.getUserId(), id -> new ArrayList<>())
            .add(new Due(token, leadDays));
      }
    }
    if (due.isEmpty()) {
      return;
    }
    Map<UUID, User> owners =
        users.findAllById(due.keySet()).stream()
            .collect(Collectors.toMap(User::getId, Function.identity()));
    int sent = 0;
    for (Map.Entry<UUID, List<Due>> entry : due.entrySet()) {
      User owner = owners.get(entry.getKey());
      if (owner == null) {
        continue;
      }
      for (Due reminder : entry.getValue()) {
        if (remindOnce(owner, reminder)) {
          sent++;
        }
      }
    }
    log.info("External access tokens: {} expiry reminder(s) sent", sent);
  }

  /** Claims the reminder and queues the mail in one transaction; false when already claimed. */
  private boolean remindOnce(User owner, Due reminder) {
    ExternalAccessToken token = reminder.token();
    return Boolean.TRUE.equals(
        transactions.execute(
            status -> {
              if (tokens.claimExpiryReminder(token.getId(), reminder.leadDays()) == 0) {
                return false;
              }
              mailer.sendExpiring(owner, token.getName(), token.getExpiresAt());
              return true;
            }));
  }
}
