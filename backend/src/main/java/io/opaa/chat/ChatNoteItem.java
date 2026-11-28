package io.opaa.chat;

import io.opaa.api.types.ChatNoteItemKind;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * One persisted Gesprächsnotiz point of a {@link Chat} (ADR-0031), condensed from a user message.
 * {@link #position} is a per-chat ordinal, strictly increasing and never reused, unique via {@code
 * uk_chat_note_items_chat_position}. {@code organization_id} is set by a trigger from {@code
 * chat_id}, never by the application (see {@link Chat#getReferencedLibraryIds()}).
 */
@Entity
@Table(name = "chat_note_items")
public class ChatNoteItem {

  @Id private UUID id;

  @Column(name = "chat_id", nullable = false, updatable = false)
  private UUID chatId;

  @Column(name = "position", nullable = false, updatable = false)
  private int position;

  @Column(name = "text", nullable = false, updatable = false, length = 200)
  private String text;

  @Enumerated(EnumType.STRING)
  @Column(name = "kind", nullable = false, updatable = false, length = 20)
  private ChatNoteItemKind kind;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  protected ChatNoteItem() {}

  public ChatNoteItem(UUID chatId, int position, String text, ChatNoteItemKind kind) {
    this.id = UUID.randomUUID();
    this.chatId = chatId;
    this.position = position;
    this.text = text;
    this.kind = kind;
  }

  @PrePersist
  void onCreate() {
    this.createdAt = Instant.now();
  }

  public UUID getId() {
    return id;
  }

  public UUID getChatId() {
    return chatId;
  }

  public int getPosition() {
    return position;
  }

  public String getText() {
    return text;
  }

  public ChatNoteItemKind getKind() {
    return kind;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  /** The read view of this row - what leaves the chat package. */
  public ChatNotePoint toPoint() {
    return new ChatNotePoint(id, text, kind, createdAt);
  }
}
