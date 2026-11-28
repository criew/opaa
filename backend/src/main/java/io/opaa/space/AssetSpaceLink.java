package io.opaa.space;

/**
 * One asset's view of one space it is associated with, with the space's name and whether a member
 * cannot read the asset. Domain counterpart of {@code AssetSpaceAssociationResponse}. Without
 * {@code managementDetail} (below {@link io.opaa.api.types.AssetRole#MANAGER}) reader circle,
 * creator and creation time are neither resolved nor mapped.
 */
public record AssetSpaceLink(
    SpaceAssetAssociation association,
    String spaceName,
    boolean narrowerReaderCircle,
    String createdByDisplayName,
    boolean managementDetail) {}
