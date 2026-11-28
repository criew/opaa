package io.opaa.chat;

import io.opaa.api.types.ChatStatus;
import io.opaa.metadata.MetadataFilter;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Domain counterpart of the generated {@code ChatDetail}: a {@link Chat} with its chronologically
 * ordered message history, mirroring the DTO's getter shape.
 */
public final class ChatConversation {

  private final UUID id;
  private final UUID spaceId;
  private final UUID authorId;
  private final String title;
  private final boolean useKnowledge;
  private final List<UUID> referencedLibraryIds;
  private final MetadataFilter metadataFilter;
  private final ChatStatus status;
  private final List<ChatTurn> messages;
  private final List<ChatNotePoint> noteItems;
  private final Instant createdAt;
  private final Instant updatedAt;
  private final Instant archivedAt;
  private final Instant deletionDueAt;

  public ChatConversation(Chat chat, List<ChatTurn> messages, List<ChatNotePoint> noteItems) {
    this(chat, messages, noteItems, null);
  }

  /**
   * @param archivedAt when the requesting person archived the chat, {@code null} if it is active
   */
  public ChatConversation(
      Chat chat, List<ChatTurn> messages, List<ChatNotePoint> noteItems, Instant archivedAt) {
    this(chat, messages, noteItems, archivedAt, null);
  }

  /**
   * @param deletionDueAt when the automatic chat cleanup of the space deletes the archived chat,
   *     {@code null} if it is active or the cleanup is off
   */
  public ChatConversation(
      Chat chat,
      List<ChatTurn> messages,
      List<ChatNotePoint> noteItems,
      Instant archivedAt,
      Instant deletionDueAt) {
    this.id = chat.getId();
    this.spaceId = chat.getSpaceId();
    this.authorId = chat.getAuthorId();
    this.title = chat.getTitle();
    this.useKnowledge = chat.isUseKnowledge();
    this.referencedLibraryIds = List.copyOf(chat.getReferencedLibraryIds());
    this.metadataFilter = chat.getMetadataFilter();
    this.status = chat.getStatus();
    this.messages = messages;
    this.noteItems = List.copyOf(noteItems);
    this.createdAt = chat.getCreatedAt();
    this.updatedAt = chat.getUpdatedAt();
    this.archivedAt = archivedAt;
    this.deletionDueAt = deletionDueAt;
  }

  public UUID getId() {
    return id;
  }

  public UUID getSpaceId() {
    return spaceId;
  }

  public UUID getAuthorId() {
    return authorId;
  }

  public String getTitle() {
    return title;
  }

  public boolean getUseKnowledge() {
    return useKnowledge;
  }

  /** The chat's sticky core-field filter, {@link MetadataFilter#NONE} without one. */
  public MetadataFilter getMetadataFilter() {
    return metadataFilter;
  }

  public List<UUID> getReferencedLibraryIds() {
    return referencedLibraryIds;
  }

  public ChatStatus getStatus() {
    return status;
  }

  public List<ChatTurn> getMessages() {
    return messages;
  }

  /** The chat's Gesprächsnotiz, oldest point first; empty for a chat without one. */
  public List<ChatNotePoint> getNoteItems() {
    return noteItems;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  public Instant getArchivedAt() {
    return archivedAt;
  }

  public Instant getDeletionDueAt() {
    return deletionDueAt;
  }
}
