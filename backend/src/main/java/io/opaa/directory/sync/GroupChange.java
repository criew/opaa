package io.opaa.directory.sync;

/**
 * One group a sync run created, renamed, dissolved or stopped maintaining; {@code previousName}
 * only for a rename. {@code memberCount} (ADR-0036, Entscheidung 3): for a new group the direct
 * members the directory reports, otherwise the memberships it currently holds.
 */
public record GroupChange(
    String externalId, String name, String previousName, String sourcePath, int memberCount) {}
