package io.opaa.permission;

import java.time.Instant;
import java.time.OffsetDateTime;
import org.springframework.jdbc.core.JdbcOperations;
import org.springframework.stereotype.Component;

/**
 * Strictly monotonic source of the interval boundaries of every permission-history writer: each call
 * returns an instant greater than every boundary issued before, by any instance, at microsecond
 * resolution. Issued by the database ({@code permission_history_next_boundary()}, ADR-0032,
 * Entscheidung 3) from one installation-wide sequence; the host clock has no say.
 */
@Component
public class PermissionHistoryClock {

  private final JdbcOperations jdbc;

  public PermissionHistoryClock(JdbcOperations jdbc) {
    this.jdbc = jdbc;
  }

  /** The next boundary, on the connection of the surrounding transaction if there is one. */
  public Instant nextBoundary() {
    OffsetDateTime boundary =
        jdbc.queryForObject("SELECT permission_history_next_boundary()", OffsetDateTime.class);
    if (boundary == null) {
      throw new IllegalStateException("permission_history_next_boundary() returned no boundary");
    }
    return boundary.toInstant();
  }
}
