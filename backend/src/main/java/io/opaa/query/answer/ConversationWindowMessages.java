package io.opaa.query.answer;

import io.opaa.common.PromptText;
import io.opaa.query.citation.CitationMarkers;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.UserMessage;

/**
 * The two entrances into the conversation window (ADR-0031): {@link #answer} and {@link #reloaded}.
 * Both normalize identically (no invisible characters; answers lose citation markers, a
 * markers-only answer yields nothing), so the same chat sends the same prompt after a restart or
 * cache eviction.
 */
public final class ConversationWindowMessages {

  private ConversationWindowMessages() {}

  /**
   * The answer as the window holds it, or empty when nothing but markers and whitespace remained.
   * An empty assistant message is rejected with 400 by some providers, which would break every
   * following turn of that chat - and the reload path would reproduce it from the persisted text,
   * so it would survive a restart. The persisted text itself keeps its markers and characters.
   */
  public static Optional<AssistantMessage> answer(String answerText) {
    String withoutMarkers = CitationMarkers.strip(PromptText.withoutInvisible(answerText));
    return withoutMarkers == null || withoutMarkers.isBlank()
        ? Optional.empty()
        : Optional.of(new AssistantMessage(withoutMarkers));
  }

  /** The persisted history as the window holds it, in the order it was given. */
  public static List<Message> reloaded(List<Message> persistedHistory) {
    List<Message> window = new ArrayList<>(persistedHistory.size());
    for (Message message : persistedHistory) {
      if (message instanceof AssistantMessage) {
        answer(message.getText()).ifPresent(window::add);
      } else if (message instanceof UserMessage user) {
        window.add(new UserMessage(PromptText.withoutInvisible(user.getText())));
      } else {
        window.add(message);
      }
    }
    return List.copyOf(window);
  }
}
