package io.opaa.permission;

import java.time.Instant;

/**
 * One rights-history table's part of the retention deletion (ADR-0036, Entscheidung 8); a port
 * because the history tables live in several packages. Every new history table brings an
 * implementation; {@code PermissionHistorySweeperCoverageTest} fails for one nobody sweeps.
 */
public interface PermissionHistorySweeper {

  /** The table this sweeper deletes from, for the run's log line and for the coverage guard. */
  String historyTable();

  /**
   * Deletes every closed interval ending strictly before {@code cutoff} and returns the row count;
   * open intervals are never touched. Never removes a row a reconstruction at or after {@code cutoff}
   * would select.
   */
  int deleteClosedIntervalsEndingBefore(Instant cutoff);
}
