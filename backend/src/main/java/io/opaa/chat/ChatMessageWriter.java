package io.opaa.chat;

import io.opaa.api.types.ChatRole;
import io.opaa.common.ValidationException;
import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * The write-phase unit of one {@link ChatService#appendTurn} attempt. {@link
 * Propagation#REQUIRES_NEW} keeps a failed attempt's rollback from poisoning a retry; {@code
 * appendTurn}'s {@code NOT_SUPPORTED} keeps it from being a second connection beside an ambient
 * one.
 */
@Service
class ChatMessageWriter {

  private final ChatMessageRepository chatMessageRepository;
  private final ChatRepository chatRepository;
  private final ChatPersonalMarkRepository chatPersonalMarkRepository;
  private final ChatAttachmentRepository chatAttachmentRepository;
  private final Clock clock;

  ChatMessageWriter(
      ChatMessageRepository chatMessageRepository,
      ChatRepository chatRepository,
      ChatPersonalMarkRepository chatPersonalMarkRepository,
      ChatAttachmentRepository chatAttachmentRepository,
      Clock clock) {
    this.chatAttachmentRepository = chatAttachmentRepository;
    this.chatMessageRepository = chatMessageRepository;
    this.chatRepository = chatRepository;
    this.chatPersonalMarkRepository = chatPersonalMarkRepository;
    this.clock = clock;
  }

  /**
   * Inserts the turn at the next free sequence and applies {@link ChatRepository}'s atomic title
   * fallback and touch; un-archives the chat for the sender only. {@code usedPrompt} and {@code
   * attachmentIds} go onto the question, {@code answerAttachmentIds} onto the answer; one no longer
   * bindable rolls the turn back. Returns whether this was the chat's very first turn.
   */
  @Transactional(propagation = Propagation.REQUIRES_NEW)
  boolean writeTurnOnce(
      UUID chatId,
      UUID senderId,
      String question,
      UsedPrompt usedPrompt,
      String answer,
      String serializedSources,
      String serializedEvidence,
      String serializedAgentRun,
      String derivedTitle,
      Collection<UUID> attachmentIds,
      Collection<UUID> answerAttachmentIds) {
    int nextSequence = nextSequenceFor(chatId);
    ChatMessage questionMessage =
        chatMessageRepository.save(
            new ChatMessage(chatId, nextSequence, ChatRole.USER, question, null, usedPrompt));
    if (!attachmentIds.isEmpty()) {
      chatMessageRepository.flush();
      int bound =
          chatAttachmentRepository.bindToMessage(
              attachmentIds, senderId, chatId, questionMessage.getId());
      if (bound != attachmentIds.size()) {
        throw new ValidationException("Ein Anhang ist nicht mehr vorhanden");
      }
    }
    ChatMessage answerMessage =
        new ChatMessage(chatId, nextSequence + 1, ChatRole.ASSISTANT, answer, serializedSources);
    answerMessage.setAnswerEvidence(serializedEvidence);
    answerMessage.setAgentRun(serializedAgentRun);
    chatMessageRepository.save(answerMessage);
    if (!answerAttachmentIds.isEmpty()) {
      chatMessageRepository.flush();
      int bound =
          chatAttachmentRepository.bindToMessage(
              answerAttachmentIds, senderId, chatId, answerMessage.getId());
      if (bound != answerAttachmentIds.size()) {
        throw new ValidationException("Eine erzeugte Datei ist nicht mehr vorhanden");
      }
    }
    chatRepository.deriveTitleFromFirstQuestionIfAbsent(chatId, derivedTitle);
    chatRepository.touch(chatId, Instant.now(clock));
    if (chatPersonalMarkRepository.clearArchive(chatId, senderId) > 0) {
      chatPersonalMarkRepository.deleteIfUnmarked(chatId, senderId);
    }
    return nextSequence == 0;
  }

  /**
   * {@code MAX(sequence) + 1}, not a row count - tolerates a gap left by a deleted message without
   * colliding. Not a locking read: two concurrent turns on the same chat can still compute the same
   * value, which {@link ChatService#appendTurn}'s retry loop resolves.
   */
  private int nextSequenceFor(UUID chatId) {
    Integer maxSequence = chatMessageRepository.findMaxSequenceByChatId(chatId);
    return maxSequence == null ? 0 : maxSequence + 1;
  }
}
