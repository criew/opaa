package io.opaa.library;

import io.opaa.instance.ScheduledRunLocks;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.stereotype.Component;

/**
 * Ticks of {@link PrivateLibraryDeletionRun}: daily and every few minutes, on the own single thread
 * of {@link #privateLibraryDeletionScheduler()} (ADR-0053), so long erasures never block the shared
 * scheduler. Off with {@code opaa.library.private-deletion.schedule-enabled=false}.
 */
@Component
@ConditionalOnProperty(
    prefix = "opaa.library.private-deletion",
    name = "schedule-enabled",
    matchIfMissing = true)
public class PrivateLibraryDeletionSchedule {

  static final String SCHEDULER = "privateLibraryDeletionScheduler";

  private final PrivateLibraryDeletionRun run;

  public PrivateLibraryDeletionSchedule(PrivateLibraryDeletionRun run) {
    this.run = run;
  }

  @Bean(name = SCHEDULER, destroyMethod = "shutdown")
  static TaskScheduler privateLibraryDeletionScheduler() {
    ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
    scheduler.setPoolSize(1);
    scheduler.setThreadNamePrefix("private-library-deletion-");
    scheduler.setDaemon(true);
    scheduler.setWaitForTasksToCompleteOnShutdown(false);
    return scheduler;
  }

  @Scheduled(cron = "0 45 4 * * *", scheduler = SCHEDULER)
  @SchedulerLock(
      name = "private-library-deletion",
      lockAtLeastFor = ScheduledRunLocks.AT_LEAST_FOR_DAILY,
      lockAtMostFor = ScheduledRunLocks.AT_MOST_FOR_NIGHTLY)
  public void daily() {
    run.daily();
  }

  @Scheduled(fixedDelayString = "PT5M", initialDelayString = "PT2M", scheduler = SCHEDULER)
  @SchedulerLock(
      name = "private-library-deletion-continuation",
      lockAtLeastFor = "PT4M",
      lockAtMostFor = ScheduledRunLocks.AT_MOST_FOR_SHORT)
  public void continuePending() {
    run.continuePending();
  }
}
