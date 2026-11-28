package io.opaa.externalaccess;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.opaa.api.types.AuditObjectType;
import io.opaa.api.types.NotificationType;
import io.opaa.api.types.SystemRole;
import io.opaa.auth.User;
import io.opaa.auth.UserRepository;
import io.opaa.notification.NotificationService;
import io.opaa.ratelimit.InstallationCounters;
import io.opaa.search.MassRetrievalAlarm;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.TransactionException;

/**
 * Mass-retrieval alert of the external-access channel (ADR-0035): counts the whole channel's
 * retrievals in a sliding window in one {@link InstallationCounters} row (ADR-0053, Entscheidung
 * 12), without token, person or history; past the threshold one instance raises one notification
 * and log line, then a cooldown. No Nachweisprotokoll entry. The message names token id and window,
 * never the measured value; {@link ExternalAccessAlertRetention} deletes it.
 */
@Component
public class ExternalAccessMassRetrievalAlarm implements MassRetrievalAlarm {

  private static final Logger log = LoggerFactory.getLogger(ExternalAccessMassRetrievalAlarm.class);

  static final Duration WINDOW = Duration.ofHours(1);

  /** After an alert, the channel stays quiet for this long - see the class comment. */
  static final Duration COOLDOWN = Duration.ofHours(6);

  private static final String TITLE = "Auffällig viele Abrufe durch externe KI-Werkzeuge";

  /** The one counter of the channel; it names no token and no person. */
  static final String COUNTER_KEY = "external-access:retrievals";

  /** Every raised alert, installation-wide and without the token it names (ADR-0071). */
  static final String ALARMS_METRIC = "opaa.external_access.alarms";

  private final ExternalAccessSettingsService settings;
  private final UserRepository users;
  private final NotificationService notifications;
  private final InstallationCounters counters;
  private final ServiceAccountTokens serviceAccounts;
  private final Clock clock;
  private final Counter alarms;

  public ExternalAccessMassRetrievalAlarm(
      ExternalAccessSettingsService settings,
      UserRepository users,
      NotificationService notifications,
      InstallationCounters counters,
      ServiceAccountTokens serviceAccounts,
      Clock clock,
      MeterRegistry meterRegistry) {
    this.settings = settings;
    this.users = users;
    this.notifications = notifications;
    this.counters = counters;
    this.serviceAccounts = serviceAccounts;
    this.clock = clock;
    this.alarms =
        Counter.builder(ALARMS_METRIC)
            .description("Mass-retrieval alerts of the external-access channel, without token")
            .register(meterRegistry);
  }

  /**
   * Counts one retrieval of the channel. A {@code null} token is a signed-in person on the regular
   * REST endpoint and counts for nothing: the alert watches the external-access channel, not the
   * web interface, and a person's work is not what it is meant to notice.
   */
  @Override
  public void record(UUID organizationId, UUID accessTokenId) {
    if (accessTokenId == null) {
      return;
    }
    int threshold = settings.current().values().massRetrievalAlertThreshold();
    double measured;
    try {
      measured = counters.count(COUNTER_KEY, WINDOW);
      if (measured <= threshold || !counters.claimQuietPeriod(COUNTER_KEY, WINDOW, COOLDOWN)) {
        return;
      }
    } catch (DataAccessException | TransactionException e) {
      // The retrieval itself stands; the alert cannot count it, which the log says.
      log.warn("External access mass-retrieval counter unavailable: {}", e.getMessage());
      return;
    }
    raise(organizationId, accessTokenId, threshold, (long) Math.ceil(measured), clock.instant());
  }

  private void raise(
      UUID organizationId, UUID accessTokenId, int threshold, long measured, Instant at) {
    alarms.increment();
    log.warn(
        "External access mass-retrieval threshold exceeded: {} retrievals within {} minutes,"
            + " threshold {}, access token {}",
        measured,
        WINDOW.toMinutes(),
        threshold,
        accessTokenId);
    // Token id and time window, never the measured value; the number stands only in the application
    // log.
    String body =
        "Der Zugriff externer KI-Werkzeuge hat die Schwelle für Massenabrufe in der Stunde bis "
            + at
            + " überschritten. Betroffenes Zugangstoken: "
            + accessTokenId
            + serviceAccountOf(accessTokenId)
            + ". Bitte prüfen Sie den Vorfall und sperren Sie den Zugang, falls nötig. Diese"
            + " Meldung wird nach "
            + ExternalAccessAlertRetention.RETENTION.toDays()
            + " Tagen automatisch gelöscht.";
    List<User> administrators =
        users.findByOrganizationIdAndSystemRole(organizationId, SystemRole.SYSTEM_ADMIN);
    for (User administrator : administrators) {
      notifications.notify(
          organizationId,
          administrator.getId(),
          NotificationType.EXTERNAL_ACCESS_MASS_RETRIEVAL,
          AuditObjectType.SYSTEM_SETTING,
          accessTokenId,
          TITLE,
          body);
    }
  }

  /**
   * The Fachverfahren behind a token of a service account, named so the administration knows whom
   * to call - the account, never its responsible person; empty for a personal token.
   */
  private String serviceAccountOf(UUID accessTokenId) {
    return serviceAccounts
        .serviceAccountOf(accessTokenId)
        .map(account -> " (Dienstkonto „" + account.name() + "“)")
        .orElse("");
  }

  /**
   * Forgets the window and the cooldown - for a test, and for nothing else. Public because the
   * window is one counter of the installation: a class that drives the alert has to leave it as it
   * found it, and one that asserts on it has to start from a known state, whichever package it sits
   * in.
   */
  public void reset() {
    counters.reset(COUNTER_KEY, WINDOW);
  }
}
