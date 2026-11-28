/**
 * The asset shell (ADR-0036 Entscheidung 12): {@code assets} with {@link io.opaa.asset.Asset} as root
 * of a {@code JOINED} hierarchy, grants, Herleitung, release level, owner, history, succession,
 * transfer and catalog - one of each for all types; a type adds only a table, an entity and an
 * {@link io.opaa.asset.AssetTypeDefinition}. Builds on {@code io.opaa.permission}, never on a
 * business package ({@code ModularArchitectureTest}). Live tables naming an asset cascade with it;
 * history tables carry no foreign key (ADR-0016) and are closed by {@link
 * io.opaa.asset.AssetShellService#registerDeleted}.
 */
package io.opaa.asset;
