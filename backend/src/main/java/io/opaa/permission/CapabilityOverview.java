package io.opaa.permission;

import io.opaa.api.types.Capability;
import java.util.List;

/**
 * One capability with every subject currently holding it; one entry per {@link Capability}, including
 * unheld ones, and per scope for a scoped capability (ADR-0036, Entscheidung 5).
 *
 * @param scope {@code null} for an unscoped capability
 * @param scopeLabel the German name of {@code scope}, {@code null} with it
 */
public record CapabilityOverview(
    Capability capability, String scope, String scopeLabel, List<CapabilityGrantView> grants) {}
