package io.opaa.chat;

import java.time.Instant;

/**
 * A chat as one person sees it in their list: the chat plus that person's own marks.
 *
 * @param deletionDueAt when the automatic cleanup deletes the archived chat, or {@code null} if it
 *     is active or the cleanup is off
 */
public record ChatListEntry(
    Chat chat, Instant pinnedAt, Instant archivedAt, Instant deletionDueAt) {

  public ChatListEntry(Chat chat, Instant pinnedAt, Instant archivedAt) {
    this(chat, pinnedAt, archivedAt, null);
  }
}
