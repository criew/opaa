package io.opaa.permission;

import io.opaa.api.types.SuccessionKind;
import io.opaa.api.types.SuccessionObjectType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * One package's answer to one of the three findings (ADR-0036 Entscheidung 6): asset owner, capable
 * space {@code ADMIN}, active group steward. Implementations derive from the current state and
 * store nothing, so a resolved object leaves the list on the next read.
 */
public interface SuccessionFindingSource {

  /** Which tab of the operational list this source fills. */
  SuccessionKind kind();

  /** Whether it reports objects of {@code objectType}. */
  boolean answersFor(SuccessionObjectType objectType);

  /** Everything of this kind currently found in one organization. */
  List<SuccessionFinding> findingsOf(UUID organizationId);

  /**
   * The same question for one object - what the object's own view and the reach guards ask. Empty
   * for a source whose finding is not a property of a single object (the two group tabs), and for
   * an object that is in order.
   */
  default Optional<SuccessionFinding> findingFor(UUID objectId) {
    return Optional.empty();
  }
}
