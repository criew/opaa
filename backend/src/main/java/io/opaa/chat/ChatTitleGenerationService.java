package io.opaa.chat;

import io.opaa.common.PromptText;
import io.opaa.compliance.DataFlow;
import io.opaa.llm.ActiveChatModelResolver;
import io.opaa.observability.ModelCallPurpose;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

/**
 * Generates a short German chat title from the first turn on the active chat model, off the request
 * thread ({@code chatTitleTaskExecutor}, ADR-0053), after the turn and fallback title committed.
 * Applied via {@link ChatRepository#applyGeneratedTitleIfGenerated}, a no-op for a title the user
 * set. Every failure is logged and swallowed; no retry, the fallback title stays.
 */
@DataFlow("chat-model")
@Service
public class ChatTitleGenerationService {

  private static final Logger log = LoggerFactory.getLogger(ChatTitleGenerationService.class);

  /**
   * Defensive cap in case the model ignores the "höchstens 6 Wörter" instruction - {@code
   * chats.title} is {@code varchar(255)}, but a title this long would defeat the point of the
   * feature regardless of column width.
   */
  static final int GENERATED_TITLE_MAX_LENGTH = 80;

  private static final String TITLE_PROMPT_TEMPLATE =
      """
      Formuliere für den folgenden Chat-Verlauf einen kurzen, deutschen Titel - höchstens 6 \
      Wörter, ohne Anführungszeichen, ohne Satzzeichen am Ende. Antworte ausschließlich mit dem \
      Titel selbst, ohne Erklärung.

      Frage: %s

      Antwort: %s
      """;

  private final ActiveChatModelResolver activeChatModelResolver;
  private final ChatRepository chatRepository;

  public ChatTitleGenerationService(
      ActiveChatModelResolver activeChatModelResolver, ChatRepository chatRepository) {
    this.activeChatModelResolver = activeChatModelResolver;
    this.chatRepository = chatRepository;
  }

  @Async("chatTitleTaskExecutor")
  public void generateTitleAsync(UUID chatId, String question, String answer) {
    try {
      String generatedTitle = requestTitle(question, answer);
      if (generatedTitle == null) {
        log.warn(
            "Chat title generation returned no usable title for chat {} - keeping the fallback"
                + " title",
            chatId);
        return;
      }
      int updated = chatRepository.applyGeneratedTitleIfGenerated(chatId, generatedTitle);
      if (updated == 0) {
        log.debug(
            "Chat {} already has a CUSTOM title (or no longer exists) - discarding the generated"
                + " title",
            chatId);
      }
    } catch (RuntimeException e) {
      // Covers both the LLM call and the write itself - any failure here leaves the fallback title
      // untouched and never surfaces to a caller, since this runs well after
      // QueryService#query already returned its response.
      log.warn("Chat title generation failed for chat {} - keeping the fallback title", chatId, e);
    }
  }

  private String requestTitle(String question, String answer) {
    String prompt =
        TITLE_PROMPT_TEMPLATE.formatted(
            PromptText.withoutInvisible(question), PromptText.withoutInvisible(answer));
    ChatClient chatClient = activeChatModelResolver.resolveChatClient();
    ChatResponse response = chatClient.prompt().user(prompt).call().chatResponse();
    activeChatModelResolver.recordUsage(ModelCallPurpose.AUXILIARY, chatClient, response);
    if (response == null
        || response.getResult() == null
        || response.getResult().getOutput() == null) {
      return null;
    }
    return sanitize(response.getResult().getOutput().getText());
  }

  /**
   * Strips whatever the model added despite the prompt's instructions not to: surrounding quotes, a
   * trailing full stop, extra lines beyond the first - then applies {@link
   * #GENERATED_TITLE_MAX_LENGTH} as a last-resort safety net.
   */
  private String sanitize(String rawTitle) {
    if (rawTitle == null) {
      return null;
    }
    String firstLine = rawTitle.strip().lines().findFirst().orElse("").strip();
    String withoutQuotes = firstLine.replaceAll("^[\"'„“”«»]+|[\"'„“”«».]+$", "").strip();
    if (withoutQuotes.isEmpty()) {
      return null;
    }
    return withoutQuotes.length() > GENERATED_TITLE_MAX_LENGTH
        ? withoutQuotes.substring(0, GENERATED_TITLE_MAX_LENGTH - 1).stripTrailing() + "…"
        : withoutQuotes;
  }
}
