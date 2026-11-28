/**
 * The permission model: subjects, asset grants, the rights formula and its Herleitung, and the
 * rights history (ADR-0036, Entscheidung 12). Depends on no business package nor the asset shell;
 * needs are declared as ports (e.g. {@link io.opaa.permission.GroupMembershipSource}), held by
 * {@code ModularArchitectureTest}. Grants are type-independent ({@link
 * io.opaa.permission.AssetType} plus id). The only floor outside the formula is the asset
 * administration's, never the search.
 */
package io.opaa.permission;
