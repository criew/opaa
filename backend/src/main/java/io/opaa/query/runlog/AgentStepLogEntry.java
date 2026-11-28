package io.opaa.query.runlog;

import java.time.Instant;

/**
 * One tool call of an agent run as the step log keeps it.
 *
 * @param recordedAt the database time of the write; {@code null} on an entry about to be written.
 * @param hitCount the passages found; {@code null} for a tool that finds none.
 */
public record AgentStepLogEntry(
    int stepIndex,
    Instant recordedAt,
    String tool,
    String status,
    Integer hitCount,
    long durationMs,
    String abortReason) {}
