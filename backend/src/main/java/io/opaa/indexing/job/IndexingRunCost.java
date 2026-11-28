package io.opaa.indexing.job;

/**
 * What one connector run cost, recorded once at its end; {@code null} on a job means the run never
 * reached its body. Counts stay 0 for a source without a meter for them.
 *
 * @param incomplete the run stopped in an orderly way (budget spent) and the next run continues
 */
public record IndexingRunCost(
    int requestsSent,
    int throttleCount,
    long throttleWaitMillis,
    int attachmentsProcessed,
    int attachmentsSkipped,
    int attachmentsFailed,
    boolean incomplete,
    long bytesDownloaded) {}
