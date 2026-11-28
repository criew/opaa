package io.opaa.group;

import java.util.List;

/**
 * A group with its members' and stewards' display names and its origin. {@code provider} is null
 * exactly for an internal group; {@code stewards} is empty for a provider group and while
 * succession is open; {@code members} is {@code null} when withheld from an administration reader
 * (ADR-0036, Entscheidung 9).
 */
public record GroupDetail(
    Group group,
    List<GroupMemberView> members,
    List<GroupStewardView> stewards,
    GroupProviderView provider) {}
