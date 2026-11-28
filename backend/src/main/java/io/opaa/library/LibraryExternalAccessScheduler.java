package io.opaa.library;

import io.opaa.common.ConditionalOnFeature;
import io.opaa.common.Feature;
import io.opaa.instance.ScheduledRunLocks;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Daily run of the Fremdzugangsfreigabe at 03:40 server time, one instance per night under the
 * scheduled-run lock (ADR-0053); the services claim releases under a row lock. The reminder runs
 * before the expiry, so a release expiring today was still announced.
 */
@ConditionalOnFeature(Feature.EXTERNAL_ACCESS)
@Component
public class LibraryExternalAccessScheduler {

  private final LibraryExternalAccessReminderService reminderService;
  private final LibraryExternalAccessExpiryService expiryService;

  public LibraryExternalAccessScheduler(
      LibraryExternalAccessReminderService reminderService,
      LibraryExternalAccessExpiryService expiryService) {
    this.reminderService = reminderService;
    this.expiryService = expiryService;
  }

  @Scheduled(cron = "0 40 3 * * *")
  @SchedulerLock(
      name = "library-external-access",
      lockAtLeastFor = ScheduledRunLocks.AT_LEAST_FOR_DAILY,
      lockAtMostFor = ScheduledRunLocks.AT_MOST_FOR_NIGHTLY)
  public void runDaily() {
    reminderService.runOnce();
    expiryService.runOnce();
  }
}
