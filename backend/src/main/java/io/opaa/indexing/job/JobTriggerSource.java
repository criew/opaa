package io.opaa.indexing.job;

/**
 * Who started an {@link IndexingJob}: a person, the library's schedule, or a push notification
 * drained by {@code io.opaa.indexing.run.SourceEventIntake}. Domain twin of {@code
 * io.opaa.api.dto.IndexingTriggerSource}.
 */
public enum JobTriggerSource {
  MANUAL,
  SCHEDULED,
  WEBHOOK
}
