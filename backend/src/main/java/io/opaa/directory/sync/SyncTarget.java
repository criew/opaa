package io.opaa.directory.sync;

import java.util.UUID;

/**
 * The one provider a synchronisation run is bound to (ADR-0036, Entscheidung 2): subjects resolve
 * only among accounts of its issuer, and created groups carry {@link #providerId()}. The {@code
 * dev} mode has no provider row and no synchronisation (Entscheidung 11).
 */
public record SyncTarget(UUID organizationId, UUID providerId, String issuer, String displayName) {}
