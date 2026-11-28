package io.opaa.permission;

import io.opaa.instance.ScheduledRunLocks;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Runs the rights history's retention deletion monthly without operator action; no enable flag. On
 * the 1st at 04:00 server time, after the protocol deletion (03:00) and the diagnostic context
 * protocol's (03:30); one instance at a time via {@code @SchedulerLock} (ADR-0053).
 */
@Component
public class PermissionHistoryRetentionScheduler {

  private final PermissionHistoryRetentionDeletionService deletionService;

  PermissionHistoryRetentionScheduler(PermissionHistoryRetentionDeletionService deletionService) {
    this.deletionService = deletionService;
  }

  @Scheduled(cron = "0 0 4 1 * *")
  @SchedulerLock(
      name = "permission-history-retention",
      lockAtLeastFor = ScheduledRunLocks.AT_LEAST_FOR_DAILY,
      lockAtMostFor = ScheduledRunLocks.AT_MOST_FOR_NIGHTLY)
  public void deleteExpiredPermissionHistory() {
    deletionService.runOnce();
  }
}
