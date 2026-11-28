package io.opaa.query.runlog;

import java.time.Instant;

/**
 * One sandbox of an agent run as the sandbox log keeps it: counts and sizes, never a script, a file
 * name or a file's content.
 *
 * @param recordedAt the database time of the write; {@code null} on an entry about to be written.
 */
public record AgentSandboxLogEntry(
    String sessionRef,
    Instant recordedAt,
    String tool,
    String status,
    int scriptRuns,
    long durationMs,
    int fileCount,
    long fileBytes,
    String abortReason) {}
