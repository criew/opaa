package io.opaa.space;

import io.opaa.api.types.SpaceRole;

/**
 * A space plus what its detail response shows beyond the entity: the caller's effective role
 * (possibly via a group), "Nachfolge offen" (ADR-0036, Entscheidung 6), the chat cleanup periods
 * and the model instruction the caller may read (none for another person's personal space). Domain
 * counterpart of {@code SpaceResponse}.
 */
public record SpaceDetail(
    Space space,
    SpaceRole userRole,
    boolean successionOpen,
    ChatAutoCleanupPeriods chatAutoCleanup,
    String modelInstruction) {}
