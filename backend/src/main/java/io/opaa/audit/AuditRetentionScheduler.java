package io.opaa.audit;

import io.opaa.instance.ScheduledRunLocks;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Runs {@link AuditRetentionDeletionService#runOnce()} on the 1st of every month at 03:00 server
 * time; what a call removes follows from the configured period alone.
 */
@Component
public class AuditRetentionScheduler {

  private final AuditRetentionDeletionService deletionService;

  public AuditRetentionScheduler(AuditRetentionDeletionService deletionService) {
    this.deletionService = deletionService;
  }

  @Scheduled(cron = "0 0 3 1 * *")
  @SchedulerLock(
      name = "audit-retention",
      lockAtLeastFor = ScheduledRunLocks.AT_LEAST_FOR_DAILY,
      lockAtMostFor = ScheduledRunLocks.AT_MOST_FOR_NIGHTLY)
  public void deleteExpiredAuditLogPartitions() {
    deletionService.runOnce();
  }
}
