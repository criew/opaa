package io.opaa.directory.sync;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;

/**
 * The print of a synchronisation plan as shown (ADR-0036, Entscheidung 3): every proposed change in
 * canonical, order-independent form - group creations, renames, dissolutions, reactivations, parent
 * and path, membership adds/removes, account locks/unlocks. Excludes computation time, message and
 * outcome, so identical plans minutes apart compare equal.
 */
final class DirectorySyncPlanFingerprint {

  private DirectorySyncPlanFingerprint() {}

  /** Separator that cannot occur in an external id, a name or a uuid. */
  private static final String SEPARATOR = "\u001f";

  static String of(
      SyncReport report,
      Collection<String> reactivatedExternalIds,
      Map<String, String> parentExternalIdByExternalId,
      Map<String, String> sourcePathByExternalId) {
    List<String> lines = new ArrayList<>();
    for (String externalId : reactivatedExternalIds) {
      lines.add(line("reactivate", externalId));
    }
    parentExternalIdByExternalId.forEach(
        (externalId, parentExternalId) ->
            lines.add(line("parent", externalId, String.valueOf(parentExternalId))));
    sourcePathByExternalId.forEach(
        (externalId, sourcePath) ->
            lines.add(line("path", externalId, String.valueOf(sourcePath))));
    for (GroupChange change : report.groupsCreated()) {
      lines.add(line("create", change.externalId(), change.name()));
    }
    for (GroupChange change : report.groupsRenamed()) {
      lines.add(line("rename", change.externalId(), change.name()));
    }
    for (GroupChange change : report.groupsDissolved()) {
      lines.add(line("dissolve", change.externalId()));
    }
    for (MembershipChange change : report.membershipChanges()) {
      for (UserRef added : change.added()) {
        lines.add(line("add", change.externalId(), added.id().toString()));
      }
      for (UserRef removed : change.removed()) {
        lines.add(line("remove", change.externalId(), removed.id().toString()));
      }
    }
    for (UserRef locked : report.accountsLocked()) {
      lines.add(line("lock", locked.id().toString()));
    }
    for (UserRef unlocked : report.accountsUnlocked()) {
      lines.add(line("unlock", unlocked.id().toString()));
    }
    lines.sort(String::compareTo);
    return sha256(String.join(SEPARATOR, lines));
  }

  private static String line(String kind, String... parts) {
    return kind + SEPARATOR + String.join(SEPARATOR, parts);
  }

  private static String sha256(String value) {
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException("SHA-256 is required by every JRE", e);
    }
  }
}
