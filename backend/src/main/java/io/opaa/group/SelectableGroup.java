package io.opaa.group;

import java.util.List;

/**
 * One group as the Subjekt-Auswahl shows it (ADR-0036, Entscheidung 9): name, origin, active-account
 * count, never members; the "kleine Gruppe" suppression is already applied.
 *
 * @param name null for a protected group resolved by its id.
 * @param activeMemberCount null when {@code smallGroup} is true and for a protected group.
 * @param selectable false for a group that must not become a new grant target or space member;
 *     {@code dissolved}, {@code providerDisabled}, {@code unmaintained} and {@code deactivated} say
 *     why.
 * @param responsible the stewards of a protected internal group; empty otherwise.
 */
public record SelectableGroup(
    Group group,
    String name,
    List<String> responsible,
    GroupProviderView provider,
    Integer activeMemberCount,
    boolean smallGroup,
    boolean emptyGroup,
    boolean selectable,
    boolean dissolved,
    boolean providerDisabled,
    boolean unmaintained,
    boolean deactivated) {}
