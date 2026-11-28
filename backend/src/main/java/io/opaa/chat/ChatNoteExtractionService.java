package io.opaa.chat;

import io.opaa.common.ConflictException;
import io.opaa.common.NotFoundException;
import io.opaa.common.PromptText;
import io.opaa.compliance.DataFlow;
import io.opaa.llm.ActiveChatModelResolver;
import io.opaa.observability.ChatMetrics;
import io.opaa.observability.ModelCallPurpose;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

/**
 * Condenses the user message of a finished turn into at most {@link
 * ChatNoteExtraction#MAX_POINTS_PER_TURN} Gesprächsnotiz points (ADR-0031), off the request thread,
 * on the active chat model. Only user messages, never answers. No retry: a failure means this turn
 * contributes no points and surfaces to nobody. The write goes through {@link
 * ChatNoteService#append}.
 */
@DataFlow("chat-model")
@Service
public class ChatNoteExtractionService {

  private static final Logger log = LoggerFactory.getLogger(ChatNoteExtractionService.class);

  private final ActiveChatModelResolver activeChatModelResolver;
  private final ChatNoteService chatNoteService;
  private final ChatService chatService;
  private final ChatMetrics metrics;

  public ChatNoteExtractionService(
      ActiveChatModelResolver activeChatModelResolver,
      ChatNoteService chatNoteService,
      ChatService chatService,
      ChatMetrics metrics) {
    this.activeChatModelResolver = activeChatModelResolver;
    this.chatNoteService = chatNoteService;
    this.chatService = chatService;
    this.metrics = metrics;
  }

  /**
   * Condenses {@code userMessage} and appends what the note accepts. Runs after the answer has
   * already been returned and the turn persisted, so the person's thinking time hides the latency
   * and a question arriving before this finishes simply runs on the previous state - harmless,
   * because that turn is still in the conversation window verbatim.
   */
  @Async("chatNoteTaskExecutor")
  public void condenseAsync(UUID chatId, UUID spaceId, String userMessage) {
    try {
      List<ChatNoteCandidate> candidates = condense(userMessage);
      if (candidates.isEmpty()) {
        metrics.recordEmptyNoteExtraction();
        return;
      }
      // An archived space accepts no change to an existing chat, so the result is discarded; the
      // same guard ChatService#appendTurn uses.
      if (spaceArchivedOrGone(spaceId)) {
        metrics.recordDiscardedNoteExtraction();
        log.debug(
            "Chat note condensation discarded for chat {} - its space was archived in the meantime",
            chatId);
        return;
      }
      if (chatNoteService.append(chatId, candidates).isEmpty()) {
        metrics.recordEmptyNoteExtraction();
        return;
      }
      metrics.recordAppliedNoteExtraction();
    } catch (RuntimeException e) {
      // Covers the model call and the write alike. No content in the message: the condensed text
      // is what the person wrote, which never goes into the application log (ADR-0068, decision 1).
      metrics.recordFailedNoteExtraction();
      log.warn(
          "Chat note condensation failed for chat {} - this turn contributes no note points and is"
              + " not retried",
          chatId,
          e);
    }
  }

  /**
   * The model call and parsing alone, synchronous and without persistence, for the multi-turn
   * evaluation harness. Throws whatever the model call throws.
   */
  public List<ChatNoteCandidate> condense(String userMessage) {
    if (userMessage == null || userMessage.isBlank()) {
      return List.of();
    }
    ChatClient chatClient = activeChatModelResolver.resolveChatClient();
    ChatResponse response =
        chatClient
            .prompt()
            .user(ChatNoteExtraction.prompt(PromptText.withoutInvisible(userMessage)))
            .call()
            .chatResponse();
    activeChatModelResolver.recordUsage(ModelCallPurpose.NOTE, chatClient, response);
    if (response == null
        || response.getResult() == null
        || response.getResult().getOutput() == null) {
      return List.of();
    }
    return ChatNoteExtraction.parse(response.getResult().getOutput().getText());
  }

  private boolean spaceArchivedOrGone(UUID spaceId) {
    try {
      chatService.requireSpaceNotArchived(spaceId);
      return false;
    } catch (ConflictException | NotFoundException e) {
      return true;
    }
  }
}
