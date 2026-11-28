package io.opaa.space;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SpaceRepository extends JpaRepository<Space, UUID> {

  List<Space> findDistinctByMembershipsUserId(UUID userId);

  @Query(
      "select distinct s from Space s "
          + "left join fetch s.memberships "
          + "where s.id in (select m.space.id from SpaceMembership m where m.userId = :userId)")
  List<Space> findDistinctByMembershipsUserIdWithMemberships(@Param("userId") UUID userId);

  /**
   * The spaces one of the caller's groups is a member of. Separate from the query above rather than
   * one disjunction: a caller who belongs to no group would otherwise have to send an empty {@code
   * IN} list. Never called with an empty set - see {@code SpaceService#listSpaces}.
   */
  @Query(
      "select distinct s from Space s "
          + "left join fetch s.memberships "
          + "where s.id in (select m.space.id from SpaceMembership m where m.groupId in :groupIds)")
  List<Space> findDistinctByMembershipGroupIdsWithMemberships(
      @Param("groupIds") Collection<UUID> groupIds);

  @Query("select distinct s from Space s left join fetch s.memberships where s.id = :spaceId")
  Optional<Space> findByIdWithMemberships(@Param("spaceId") UUID spaceId);

  /**
   * Every space of one organization with its memberships, for the operational list's question after
   * a capable ADMIN. The fetch join is the point: without it that is one query per row.
   */
  @Query(
      "select distinct s from Space s left join fetch s.memberships "
          + "where s.organizationId = :organizationId")
  List<Space> findByOrganizationIdWithMemberships(@Param("organizationId") UUID organizationId);

  boolean existsByOwnerIdAndIsDefaultTrue(UUID ownerId);

  /** Every space the user owns - what deleting a local account has to be clear of. */
  List<Space> findByOwnerId(UUID ownerId);

  /**
   * Inserts the user's default space and its owner {@code ADMIN} membership in one CTE statement;
   * does nothing if {@code uk_spaces_default_owner} conflicts, so no membership is inserted either.
   * Writes no rights-history interval (ADR-0036 Entscheidung 8): the personal space belongs to the
   * account and goes with it, so {@link SpaceMembershipHistoryService#spaceIdsAsOf} does not report
   * it.
   */
  @Modifying
  @Query(
      value =
          "WITH new_space AS ("
              + "  INSERT INTO spaces"
              + "    (id, name, is_default, owner_id, organization_id, created_at, updated_at)"
              + "  VALUES"
              + "    (:spaceId, :name, true, :ownerId, :organizationId, now(), now())"
              + "  ON CONFLICT (owner_id) WHERE is_default DO NOTHING"
              + "  RETURNING id"
              + ") "
              + "INSERT INTO space_memberships"
              + "  (id, subject_type, user_id, space_id, role, organization_id, created_at) "
              + "SELECT :membershipId, 'USER', :ownerId, id, 'ADMIN', :organizationId, now() FROM new_space",
      nativeQuery = true)
  void insertDefaultSpaceIfAbsent(
      @Param("spaceId") UUID spaceId,
      @Param("membershipId") UUID membershipId,
      @Param("name") String name,
      @Param("ownerId") UUID ownerId,
      @Param("organizationId") UUID organizationId);
}
