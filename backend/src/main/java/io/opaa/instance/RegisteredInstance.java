package io.opaa.instance;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * One row of the instance register (ADR-0053, Entscheidung 3); times and liveness by database
 * clock.
 *
 * @param id the identity of one process start
 * @param stoppedAt when it signed off; {@code null} while it has not
 * @param alive neither signed off nor missed its heartbeat beyond {@code opaa.instance.dead-after}
 */
public record RegisteredInstance(
    UUID id,
    String hostName,
    String version,
    Instant startedAt,
    Instant heartbeatAt,
    Instant stoppedAt,
    boolean alive) {

  public RegisteredInstance {
    Objects.requireNonNull(id, "id");
    Objects.requireNonNull(version, "version");
    Objects.requireNonNull(startedAt, "startedAt");
    Objects.requireNonNull(heartbeatAt, "heartbeatAt");
  }
}
