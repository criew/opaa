package io.opaa.group;

import io.opaa.api.types.GroupMechanism;
import java.time.Instant;
import java.util.UUID;

/**
 * The identity provider a group originates from (ADR-0036, Entscheidung 2); {@code enabled}
 * explains why a group is not selectable. {@code mechanism}, {@code syncIntervalMinutes} and {@code
 * lastSyncAt} show every member the delay of the directory run (Entscheidung 3); the latter two are
 * null unless the mechanism is {@link GroupMechanism#DIRECTORY}, {@code lastSyncAt} also until the
 * first run.
 */
public record GroupProviderView(
    UUID id,
    String displayName,
    boolean external,
    boolean enabled,
    GroupMechanism mechanism,
    Integer syncIntervalMinutes,
    Instant lastSyncAt) {}
