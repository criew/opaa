package io.opaa.space;

import java.util.List;

/**
 * A space's associated assets as the caller may see them, with count-free flags independent of
 * {@code items} ({@link SpaceAssetAssociationService#listForSpace}).
 *
 * @param hasUnreadableAssociations an association was left out because the caller cannot read it;
 *     never how many or which
 * @param hasKnowledge at least one associated knowledge library, readable or not
 * @param hasReadableKnowledge at least one associated knowledge library the caller may read
 */
public record SpaceAssetLinks(
    boolean hasAssociations,
    boolean hasUnreadableAssociations,
    boolean hasKnowledge,
    boolean hasReadableKnowledge,
    List<SpaceAssetLink> items) {}
