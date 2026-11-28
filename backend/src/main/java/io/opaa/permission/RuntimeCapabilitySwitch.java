package io.opaa.permission;

import io.opaa.api.types.Capability;

/**
 * An installation switch that offers or withholds one {@link Capability} at runtime. Asked on every
 * evaluation by {@link CapabilityService}, so it must be a cheap read, never cached across
 * instances (ADR-0053). Withheld, the capability is neither held nor listed; its grants stay
 * stored.
 */
public interface RuntimeCapabilitySwitch {

  /** The capability this switch offers or withholds. */
  Capability capability();

  /** Whether the installation offers the capability right now. */
  boolean offered();
}
