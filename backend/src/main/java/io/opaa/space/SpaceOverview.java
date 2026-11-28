package io.opaa.space;

import io.opaa.api.types.SpaceRole;
import io.opaa.permission.SuccessionFinding;

/**
 * A space with the overview card's figures (libraries, the caller's own chats), the caller's
 * effective role, "Nachfolge offen" (ADR-0036, Entscheidung 6) and the chat cleanup periods ({@code
 * null} leaves them out). Domain counterpart of {@code SpaceListResponse}.
 */
public record SpaceOverview(
    Space space,
    int libraryCount,
    int chatCount,
    SpaceRole userRole,
    boolean successionOpen,
    SuccessionFinding succession,
    ChatAutoCleanupPeriods chatAutoCleanup) {

  public SpaceOverview(
      Space space,
      int libraryCount,
      int chatCount,
      SpaceRole userRole,
      boolean successionOpen,
      SuccessionFinding succession) {
    this(space, libraryCount, chatCount, userRole, successionOpen, succession, null);
  }
}
