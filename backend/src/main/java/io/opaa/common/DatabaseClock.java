package io.opaa.common;

import java.time.Instant;

/**
 * The clock shared by all instances: the database clock (ADR-0053, Entscheidung 9). Use it, or
 * {@code clock_timestamp()} in the statement, for any time another instance compares; process-local
 * comparisons use the {@link java.time.Clock} of {@link ClockConfiguration}. Each call is a round
 * trip with microsecond resolution; not monotonic.
 */
@FunctionalInterface
public interface DatabaseClock {

  /** The current time of the database, {@code clock_timestamp()}, not the transaction start. */
  Instant now();
}
