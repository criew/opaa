package io.opaa.directory.sync;

import java.util.Objects;
import java.util.Set;

/**
 * One group as reported by the directory for a single synchronisation snapshot.
 *
 * @param externalId the directory's stable identifier (objectGUID or SCIM {@code externalId}),
 *     matched on instead of {@code name} so a rename never orphans a grant
 * @param name the group's current display name in the directory
 * @param parentExternalId the parent unit's {@code externalId}, or {@code null} at the top; recorded
 *     as reported, membership is never resolved transitively through it
 * @param sourcePath the reported path ("/Haus/Referat 50") or {@code null}; display only, never
 *     matched on
 * @param memberSubjects the OIDC {@code subject} of every direct member, matched against {@code
 *     User.subject} in the organization; unmatched subjects are skipped (no provisioning)
 */
public record DirectoryGroup(
    String externalId,
    String name,
    String parentExternalId,
    String sourcePath,
    Set<String> memberSubjects) {

  public DirectoryGroup {
    Objects.requireNonNull(externalId, "externalId must not be null");
    Objects.requireNonNull(name, "name must not be null");
    memberSubjects = memberSubjects == null ? Set.of() : Set.copyOf(memberSubjects);
  }
}
