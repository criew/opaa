package io.opaa.externalaccess;

import io.opaa.api.types.NotificationType;
import io.opaa.instance.ScheduledRunLocks;
import io.opaa.notification.NotificationService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Deletes the mass-retrieval alerts of {@link ExternalAccessMassRetrievalAlarm} after a short,
 * fixed period, read or unread (ADR-0035). The period is a constant: it is the bound that keeps the
 * alerts from becoming a per-token history ("kein Verlauf").
 */
@Component
public class ExternalAccessAlertRetention {

  /** How long an alert stays readable. A constant by decision - see the class comment. */
  public static final Duration RETENTION = Duration.ofDays(14);

  private static final Logger log = LoggerFactory.getLogger(ExternalAccessAlertRetention.class);

  private final NotificationService notifications;
  private final Clock clock;

  public ExternalAccessAlertRetention(NotificationService notifications, Clock clock) {
    this.notifications = notifications;
    this.clock = clock;
  }

  /** Hourly, so an alert is never kept materially longer than {@link #RETENTION}. */
  @Scheduled(cron = "0 20 * * * *")
  @SchedulerLock(
      name = "external-access-alert-retention",
      lockAtLeastFor = ScheduledRunLocks.AT_LEAST_FOR_HOURLY,
      lockAtMostFor = ScheduledRunLocks.AT_MOST_FOR_SHORT)
  public void deleteExpiredAlerts() {
    Instant cutoff = clock.instant().minus(RETENTION);
    int deleted =
        notifications.deleteOlderThan(NotificationType.EXTERNAL_ACCESS_MASS_RETRIEVAL, cutoff);
    if (deleted > 0) {
      log.info("Deleted {} external access mass-retrieval alert(s) older than {}", deleted, cutoff);
    }
  }
}
