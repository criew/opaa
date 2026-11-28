package io.opaa.permission;

import io.opaa.auth.CurrentUser;
import java.util.Optional;
import java.util.UUID;

/**
 * The members of a group for whoever granted it a right on an object (ADR-0036 Entscheidung 9),
 * implemented by {@code io.opaa.group}. Only (a) while the group holds a right at the caller's
 * object (checked by the caller), (b) if released for use (provider groups need no release), and
 * never (d) for a protected group, which yields {@link GroupMemberDisclosure#responsible()} only.
 * Withheld means empty (callers answer 404); a retrieval via the system role writes {@code
 * GROUP_MEMBERS_READ}.
 */
public interface GroupMemberDisclosureDirectory {

  /** The largest page this read hands out, whatever a caller asks for. */
  int MAX_PAGE_SIZE = 200;

  /**
   * The group's members under the rule above, or empty where it must not be disclosed at all: no
   * group of that id, a group of another organization, or an unreleased internal group.
   *
   * <p>{@code limit} is clamped to {@link #MAX_PAGE_SIZE} and becomes the {@code LIMIT} of the
   * query, so a group of five thousand never becomes five thousand rows in memory.
   */
  Optional<GroupMemberDisclosure> disclose(
      UUID groupId, UUID organizationId, CurrentUser caller, int offset, int limit);
}
