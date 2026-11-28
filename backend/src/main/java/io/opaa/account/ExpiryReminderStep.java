package io.opaa.account;

import io.opaa.api.types.LocalAccountState;
import io.opaa.auth.LocalCredentials;
import io.opaa.auth.LocalCredentialsRepository;
import io.opaa.auth.User;
import io.opaa.auth.UserRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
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
 * Sends {@code ACCOUNT_EXPIRING} to every {@code ACTIVE} local account expiring on the calendar day
 * fourteen days after the run, in the run's zone (ADR-0033, Entscheidung 11). Claimed in {@code
 * local_credentials.expiry_reminded_for} with the mail, so another instance never sends twice;
 * missed days are not caught up. Stops after {@link #TIME_BUDGET} with an ERROR line naming the
 * accounts left out.
 */
@Component
@Order(20)
public class ExpiryReminderStep implements LocalAccountMaintenanceStep {

  public static final int LEAD_DAYS = 14;
  public static final Duration TIME_BUDGET = Duration.ofMinutes(5);

  private static final Logger log = LoggerFactory.getLogger(ExpiryReminderStep.class);

  private final LocalCredentialsRepository credentials;
  private final UserRepository users;
  private final LocalAccountMailer mailer;
  private final TransactionOperations transactions;
  private final ZoneId zone;
  private final Duration budget;

  @Autowired
  public ExpiryReminderStep(
      LocalCredentialsRepository credentials,
      UserRepository users,
      LocalAccountMailer mailer,
      PlatformTransactionManager transactionManager,
      Clock clock) {
    this(
        credentials,
        users,
        mailer,
        new TransactionTemplate(transactionManager),
        clock.getZone(),
        TIME_BUDGET);
  }

  ExpiryReminderStep(
      LocalCredentialsRepository credentials,
      UserRepository users,
      LocalAccountMailer mailer,
      TransactionOperations transactions,
      ZoneId zone,
      Duration budget) {
    this.credentials = credentials;
    this.users = users;
    this.mailer = mailer;
    this.transactions = transactions;
    this.zone = zone;
    this.budget = budget;
  }

  @Override
  public String name() {
    return "expiry-reminder";
  }

  /** The window {@code [from, to)} of the calendar day {@link #LEAD_DAYS} after the run's day. */
  record Window(Instant from, Instant to) {
    boolean contains(Instant instant) {
      return !instant.isBefore(from) && instant.isBefore(to);
    }
  }

  static Window windowOf(Instant now, ZoneId zone) {
    LocalDate day = LocalDate.ofInstant(now, zone).plusDays(LEAD_DAYS);
    return new Window(
        day.atStartOfDay(zone).toInstant(), day.plusDays(1).atStartOfDay(zone).toInstant());
  }

  /** The {@code ACTIVE} accounts expiring in the window - shared with the administrators' step. */
  List<LocalCredentials> expiringAccounts(Instant now) {
    Window window = windowOf(now, zone);
    return credentials
        .findByExpiresAtGreaterThanEqualAndExpiresAtLessThan(window.from(), window.to())
        .stream()
        .filter(row -> row.state(now) == LocalAccountState.ACTIVE)
        .toList();
  }

  @Override
  public void run(Instant now) {
    List<LocalCredentials> expiring = expiringAccounts(now);
    if (expiring.isEmpty()) {
      return;
    }
    Map<UUID, User> byId =
        users.findAllById(expiring.stream().map(LocalCredentials::getUserId).toList()).stream()
            .collect(Collectors.toMap(User::getId, Function.identity()));
    long started = System.nanoTime();
    int sent = 0;
    int skipped = 0;
    for (LocalCredentials row : expiring) {
      User user = byId.get(row.getUserId());
      if (user == null) {
        continue;
      }
      if (MaintenanceBudget.exhausted(started, budget)) {
        skipped = expiring.size() - sent;
        log.error(
            "Expiry reminder: stopped after {} because {} mails took longer than the budget of {};"
                + " {} account(s) expiring in {} days get no reminder - the window will have moved"
                + " on tomorrow",
            budget,
            sent,
            budget,
            skipped,
            LEAD_DAYS);
        break;
      }
      if (remindOnce(user, row.getExpiresAt())) {
        sent++;
      }
    }
    log.info(
        "Expiry reminder: {} local account(s) expire in {} days, {} reminded, {} not",
        expiring.size(),
        LEAD_DAYS,
        sent,
        skipped);
  }

  /** Claims the reminder and queues the mail in one transaction; false when already claimed. */
  private boolean remindOnce(User user, Instant expiresAt) {
    return Boolean.TRUE.equals(
        transactions.execute(
            status -> {
              if (credentials.claimExpiryReminder(user.getId(), expiresAt) == 0) {
                return false;
              }
              mailer.sendExpiring(user, expiresAt);
              return true;
            }));
  }
}
