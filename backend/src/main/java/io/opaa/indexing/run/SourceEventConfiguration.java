package io.opaa.indexing.run;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

/** The one thread on which the event intake drains the due batches of this instance. */
@Configuration
@EnableConfigurationProperties(SourceEventProperties.class)
public class SourceEventConfiguration {

  /**
   * Dedicated one-thread scheduler of the drain (ADR-0053), so a due batch does not compete with
   * the shared scheduler; the work itself runs on {@code indexingTaskExecutor}.
   */
  @Bean(destroyMethod = "shutdown")
  TaskScheduler sourceEventScheduler() {
    ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
    scheduler.setPoolSize(1);
    scheduler.setThreadNamePrefix("source-events-");
    scheduler.setDaemon(true);
    scheduler.setWaitForTasksToCompleteOnShutdown(false);
    scheduler.initialize();
    return scheduler;
  }
}
