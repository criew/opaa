package io.opaa.group;

import io.opaa.api.types.GroupKind;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface GroupRepository extends JpaRepository<Group, UUID> {

  /**
   * Namespace of {@link #lockIdentityProviderGroups}'s advisory locks - see {@code
   * AssetGrantRepository#ASSET_GRANT_MUTATION_LOCK_NAMESPACE} for the list every namespace is
   * registered in.
   */
  int IDENTITY_PROVIDER_GROUP_LOCK_NAMESPACE = 204;

  List<Group> findByOrganizationId(UUID organizationId);

  /**
   * Same as {@link #findByOrganizationId}, but with memberships eagerly fetched - required whenever
   * the caller reads {@code getMemberships()} outside the read transaction (e.g. to compute {@code
   * memberCount} in a response mapper called from the controller, with {@code open-in-view:
   * false}); otherwise a {@code LazyInitializationException} surfaces as an unhandled 500.
   */
  @Query(
      "select distinct g from Group g left join fetch g.memberships "
          + "where g.organizationId = :organizationId")
  List<Group> findByOrganizationIdWithMemberships(@Param("organizationId") UUID organizationId);

  /** Same fetch-join reasoning as {@link #findByOrganizationIdWithMemberships}, by id set. */
  @Query("select distinct g from Group g left join fetch g.memberships where g.id in :groupIds")
  List<Group> findAllByIdWithMemberships(@Param("groupIds") Iterable<UUID> groupIds);

  @Query("select distinct g from Group g left join fetch g.memberships where g.id = :groupId")
  Optional<Group> findByIdWithMemberships(@Param("groupId") UUID groupId);

  /**
   * All {@link GroupKind#ORG_UNIT} groups of an organization, with their memberships eagerly
   * fetched - what {@code io.opaa.directory.sync.DirectorySyncService} diffs the directory's
   * snapshot against. {@link GroupKind#AD_HOC} groups are never touched by synchronisation and are
   * excluded here rather than filtered by the caller.
   */
  @Query(
      "select distinct g from Group g left join fetch g.memberships "
          + "where g.organizationId = :organizationId and g.kind = io.opaa.api.types.GroupKind.ORG_UNIT")
  List<Group> findByOrganizationIdAndKindOrgUnit(@Param("organizationId") UUID organizationId);

  /**
   * The {@link GroupKind#ORG_UNIT} groups of <b>one provider</b>, with their memberships eagerly
   * fetched - what a synchronisation run of that provider diffs its snapshot against. A run never
   * sees another provider's groups, so it can neither dissolve nor rename them.
   */
  @Query(
      "select distinct g from Group g left join fetch g.memberships"
          + " where g.organizationId = :organizationId and g.providerId = :providerId"
          + " and g.kind = io.opaa.api.types.GroupKind.ORG_UNIT")
  List<Group> findByOrganizationIdAndProviderIdAndKindOrgUnit(
      @Param("organizationId") UUID organizationId, @Param("providerId") UUID providerId);

  /**
   * One provider's groups of one kind inside one organization - the token groups a directory run
   * reports as "no longer maintained" (ADR-0036, Entscheidung 3). Scoped by organization like every
   * other read of this repository a run makes: a provider is organization-wide today (ADR-0025),
   * and the day it is not, this query must not be the one that crossed the boundary.
   */
  List<Group> findByOrganizationIdAndProviderIdAndKind(
      UUID organizationId, UUID providerId, GroupKind kind);

  /**
   * The groups of one organization whose name or source path contains {@code pattern},
   * case-insensitively (Subjekt-Auswahl); no memberships fetch-join. The database caps the rows, as
   * the endpoint is open to every member. {@code pattern} must be escaped by {@link
   * io.opaa.common.LikePatterns}.
   */
  @Query(
      "select g from Group g where g.organizationId = :organizationId"
          + " and g.protectedGroup = false"
          + " and (lower(g.name) like lower(:pattern) escape '\\'"
          + " or lower(g.sourcePath) like lower(:pattern) escape '\\')"
          + " order by g.name asc, g.id asc")
  List<Group> searchByOrganizationIdAndText(
      @Param("organizationId") UUID organizationId,
      @Param("pattern") String pattern,
      Pageable pageable);

  /**
   * The protected groups of one organization with exactly this name, case-insensitively. Separate
   * from the substring search (ADR-0036, Entscheidung 9) so the exact hit cannot be pushed out of
   * its bounded window.
   */
  @Query(
      "select g from Group g where g.organizationId = :organizationId"
          + " and g.protectedGroup = true and lower(g.name) = lower(:name)"
          + " order by g.id asc")
  List<Group> findProtectedByOrganizationIdAndName(
      @Param("organizationId") UUID organizationId, @Param("name") String name, Pageable pageable);

  /** Every group of one provider, regardless of organization - what its deletion decides on. */
  List<Group> findByProviderIdAndKind(UUID providerId, GroupKind kind);

  /**
   * The external ids of the {@link GroupKind#IDENTITY_PROVIDER} groups a user is a member of at one
   * provider - the one read {@code TokenGroupSynchronizer} pays per request to tell "nothing
   * changed" from "resync".
   */
  @Query(
      "select g.externalId from GroupMembership m join m.group g"
          + " where m.userId = :userId and g.kind = io.opaa.api.types.GroupKind.IDENTITY_PROVIDER"
          + " and g.providerId = :providerId")
  Set<String> findIdentityProviderExternalIdsOfUser(
      @Param("userId") UUID userId, @Param("providerId") UUID providerId);

  Optional<Group> findByOrganizationIdAndProviderIdAndKindAndExternalId(
      UUID organizationId, UUID providerId, GroupKind kind, String externalId);

  /** Every group of one provider - what the provider's deletion decides on (ADR-0036/2). */
  List<Group> findByProviderId(UUID providerId);

  /**
   * Serializes {@code TokenGroupSynchronizer}'s writes for one provider for the rest of the
   * transaction, so two first sign-ins naming the same new group create it once.
   */
  @Query(
      value =
          "SELECT 1 FROM (SELECT pg_advisory_xact_lock("
              + IDENTITY_PROVIDER_GROUP_LOCK_NAMESPACE
              + ", hashtext(CAST(:providerId AS text)))) acquired",
      nativeQuery = true)
  int lockIdentityProviderGroups(@Param("providerId") UUID providerId);
}
