package io.opaa.chat;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface ChatRepository extends JpaRepository<Chat, UUID> {

  /**
   * The one lookup every chat-scoped operation (get/update/delete, and the persisted-chat path of
   * {@code QueryService#query}) goes through - a chat visible to no one but its author, so "exists
   * but belongs to someone else" and "does not exist" collapse into the same empty result on
   * purpose.
   */
  Optional<Chat> findByIdAndAuthorId(UUID id, UUID authorId);

  /**
   * The author's chats of one space that are not in their chat archive, most recently active first.
   */
  @Query(
      "select c from Chat c where c.spaceId = :spaceId and c.authorId = :authorId and not exists"
          + " (select m from ChatPersonalMark m where m.chatId = c.id and m.userId = :authorId"
          + " and m.archivedAt is not null) order by c.updatedAt desc")
  List<Chat> findActiveInSpace(@Param("spaceId") UUID spaceId, @Param("authorId") UUID authorId);

  /** The author's own chats of one space among {@code ids}; every other id yields nothing. */
  List<Chat> findByIdInAndSpaceIdAndAuthorId(Collection<UUID> ids, UUID spaceId, UUID authorId);

  /** The author's imported chats of one space, active and archived alike. */
  List<Chat> findBySpaceIdAndAuthorIdAndImportKeyNotNull(UUID spaceId, UUID authorId);

  boolean existsBySpaceIdAndAuthorIdAndImportKey(UUID spaceId, UUID authorId, String importKey);

  /**
   * Used by {@code SpaceService#deleteSpace} to reject the delete with a clear 409 before it ever
   * reaches {@code fk_chats_space_organization} (ON DELETE RESTRICT).
   */
  boolean existsBySpaceId(UUID spaceId);

  /**
   * The chats in their author's chat archive since before {@code cutoff}, in spaces whose automatic
   * chat cleanup was switched on before {@code cutoff} too - the chats it deletes now.
   */
  @Query(
      value =
          """
          SELECT c.id FROM chats c JOIN spaces s ON s.id = c.space_id
          JOIN chat_personal_marks m ON m.chat_id = c.id AND m.user_id = c.author_id
          WHERE s.chat_auto_cleanup_enabled_at < :cutoff AND m.archived_at < :cutoff
            AND m.pinned_at IS NULL
          """,
      nativeQuery = true)
  List<UUID> findDueForAutoCleanupDeletion(@Param("cutoff") Instant cutoff);

  /**
   * The chats among {@code ids} that {@link #findDueForAutoCleanupDeletion} would still return now,
   * locked until the end of the transaction: a chat pinned or brought back, or a space switched off
   * since the candidates were found, drops out, and none of them can change before the delete.
   */
  @Query(
      value =
          """
          SELECT c.id FROM chats c JOIN spaces s ON s.id = c.space_id
          JOIN chat_personal_marks m ON m.chat_id = c.id AND m.user_id = c.author_id
          WHERE c.id IN (:ids)
            AND s.chat_auto_cleanup_enabled_at < :cutoff AND m.archived_at < :cutoff
            AND m.pinned_at IS NULL
          FOR UPDATE OF c, m FOR SHARE OF s
          """,
      nativeQuery = true)
  List<UUID> lockStillDueForAutoCleanupDeletion(
      @Param("ids") Collection<UUID> ids, @Param("cutoff") Instant cutoff);

  /** Whether the user authored any chat ({@code fk_chats_author_organization} is RESTRICT). */
  boolean existsByAuthorId(UUID authorId);

  /**
   * Chat counts per space for the overview card and {@code SpaceService#listSpaces}, in one grouped
   * query. Counts only the author's own chats, archived ones included; spaces without one have no
   * row.
   */
  @Query(
      "select c.spaceId as spaceId, count(c) as chatCount from Chat c"
          + " where c.spaceId in :spaceIds and c.authorId = :authorId group by c.spaceId")
  List<SpaceChatCount> countBySpaceIdInAndAuthorId(
      @Param("spaceIds") Collection<UUID> spaceIds, @Param("authorId") UUID authorId);

  interface SpaceChatCount {
    UUID getSpaceId();

    long getChatCount();
  }

  /**
   * Atomic title fallback: sets {@code title} only while it is {@code NULL}, so a concurrent rename
   * is never clobbered and a blank title the author set stays.
   *
   * @return 0 or 1; 0 means the chat had a title or no longer exists
   */
  @Transactional
  @Modifying
  @Query("UPDATE Chat c SET c.title = :title WHERE c.id = :chatId AND c.title IS NULL")
  int deriveTitleFromFirstQuestionIfAbsent(
      @Param("chatId") UUID chatId, @Param("title") String title);

  /**
   * Atomically bumps {@code chats.updated_at} on every turn for the "last use" ordering, like
   * {@link #deriveTitleFromFirstQuestionIfAbsent}.
   */
  @Transactional
  @Modifying
  @Query("UPDATE Chat c SET c.updatedAt = :updatedAt WHERE c.id = :chatId")
  void touch(@Param("chatId") UUID chatId, @Param("updatedAt") Instant updatedAt);

  /**
   * Applies an LLM-derived title only while the title is still {@code GENERATED} when the update
   * runs, so a {@code CUSTOM} title is never overwritten. Transactional on the repository itself,
   * since the async caller calls it directly.
   *
   * @return 0 or 1; 0 means the title was {@code CUSTOM} or the chat no longer exists
   */
  @Transactional
  @Modifying
  @Query(
      "UPDATE Chat c SET c.title = :title WHERE c.id = :chatId AND c.titleSource ="
          + " io.opaa.chat.TitleSource.GENERATED")
  int applyGeneratedTitleIfGenerated(@Param("chatId") UUID chatId, @Param("title") String title);
}
