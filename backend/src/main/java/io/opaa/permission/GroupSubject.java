package io.opaa.permission;

import java.util.Objects;
import java.util.UUID;

/**
 * A group seen through {@link GroupSubjectDirectory}: what a grant path decides on. A group that is
 * dissolved, of a switched-off provider (ADR-0036, Entscheidung 2), {@code unmaintained} (frozen
 * token group, Entscheidung 3) or {@code deactivated} (Entscheidung 14) keeps its grants but
 * receives no new one. {@code internal} groups have stewards; {@code protectedGroup} (Entscheidung
 * 9) decides only how the group is named to non-members ("geschützte Gruppe").
 */
public record GroupSubject(
    UUID id,
    UUID organizationId,
    String name,
    boolean dissolved,
    boolean providerDisabled,
    boolean unmaintained,
    boolean protectedGroup,
    boolean internal,
    boolean deactivated) {

  public GroupSubject {
    Objects.requireNonNull(id, "id must not be null");
    Objects.requireNonNull(organizationId, "organizationId must not be null");
  }
}
