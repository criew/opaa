package io.opaa.permission;

import java.time.Instant;

/**
 * What one pass of {@link PermissionHistoryRetentionDeletionService} did: the configured period's
 * cutoff and the rows removed. After a lengthening this cutoff lies before {@code last_cutoff}.
 */
public record PermissionHistoryRetentionRun(Instant cutoff, long deletedRows) {}
