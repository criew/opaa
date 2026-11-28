package io.opaa.chat;

import io.micrometer.core.instrument.MeterRegistry;
import io.opaa.common.ShutdownLifecycleConfiguration;
import io.opaa.observability.ChatMetrics;
import java.util.concurrent.RejectedExecutionHandler;
import java.util.concurrent.ThreadPoolExecutor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.task.TaskExecutor;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

/**
 * Wiring of the chat package: the two process-local pools of its async LLM jobs (ADR-0053),
 * separate from {@code indexingTaskExecutor}, plus note properties and metrics. {@code
 * queueCapacity} 0 makes a direct hand-off so {@code maxPoolSize} is reached; a rejection is logged
 * as a warning, never run on the caller's request thread. {@code @EnableAsync} is declared on
 * {@code IndexingConfiguration}.
 */
@Configuration
@EnableConfigurationProperties({
  ChatNoteProperties.class,
  LockedAccountChatCleanupHoldProperties.class,
  ChatAttachmentProperties.class
})
public class ChatConfiguration {

  private static final Logger log = LoggerFactory.getLogger(ChatConfiguration.class);

  @Bean
  TaskExecutor chatTitleTaskExecutor() {
    ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
    executor.setCorePoolSize(2);
    executor.setMaxPoolSize(4);
    executor.setQueueCapacity(0);
    executor.setThreadNamePrefix("chat-title-");
    // A title that is interrupted on shutdown is never generated again - the chat keeps its
    // default name. The phase buys a running call a short window (ShutdownLifecycleConfiguration).
    executor.setPhase(ShutdownLifecycleConfiguration.UNRECOVERABLE_BACKGROUND_PHASE);
    executor.setRejectedExecutionHandler(rejectionHandler("chat title generation", () -> {}));
    executor.initialize();
    return executor;
  }

  /**
   * The pool of the Gesprächsnotiz condensation, separate from the title pool because it runs once
   * per turn. A rejection is counted via {@link ChatMetrics#recordRejectedNoteExtraction()}, since
   * the task never reaches {@link ChatNoteExtractionService}.
   */
  @Bean
  TaskExecutor chatNoteTaskExecutor(ChatMetrics chatMetrics) {
    ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
    executor.setCorePoolSize(2);
    executor.setMaxPoolSize(4);
    executor.setQueueCapacity(0);
    executor.setThreadNamePrefix("chat-note-");
    // Like the title pool above: a condensation that is interrupted is lost, the note stays at its
    // previous state.
    executor.setPhase(ShutdownLifecycleConfiguration.UNRECOVERABLE_BACKGROUND_PHASE);
    executor.setRejectedExecutionHandler(
        rejectionHandler("chat note condensation", chatMetrics::recordRejectedNoteExtraction));
    executor.initialize();
    return executor;
  }

  /**
   * The pool that reads chat attachments ({@link ChatAttachmentService}), separate from the upload
   * and indexing pools so a large library run never delays the text a person just dropped into a
   * chat. Unlike the two pools above it queues: a reading is a short local job, and a full queue is
   * refused ({@link org.springframework.core.task.TaskRejectedException}), which the upload answers
   * with 429 before anything stays behind. Per instance (ADR-0053).
   */
  @Bean
  TaskExecutor chatAttachmentExecutor() {
    ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
    executor.setCorePoolSize(2);
    executor.setMaxPoolSize(4);
    executor.setQueueCapacity(20);
    executor.setThreadNamePrefix("chat-attachment-");
    // An interrupted reading leaves its row PROCESSING; ChatAttachmentCleanup marks it FAILED.
    executor.setPhase(ShutdownLifecycleConfiguration.UNRECOVERABLE_BACKGROUND_PHASE);
    executor.initialize();
    return executor;
  }

  @Bean
  ChatMetrics chatMetrics(MeterRegistry meterRegistry) {
    return new ChatMetrics(meterRegistry);
  }

  /**
   * Logs the rejection and runs {@code onRejected} - the hook that lets a pool whose rejections
   * matter for a metric record them, while a pool whose rejections are a log line only passes a
   * no-op.
   */
  private RejectedExecutionHandler rejectionHandler(String job, Runnable onRejected) {
    return (task, executor) -> {
      onRejected.run();
      log.warn(
          "{} task rejected - pool exhausted (active={}, queue={}, maxPoolSize={}); the affected"
              + " chat keeps the state it had",
          job,
          executor.getActiveCount(),
          executor.getQueue().size(),
          executor.getMaximumPoolSize());
    };
  }
}
