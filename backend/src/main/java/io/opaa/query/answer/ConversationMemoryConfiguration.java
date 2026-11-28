package io.opaa.query.answer;

import io.opaa.retrieval.QueryProperties;
import org.springframework.ai.chat.memory.ChatMemory;
import org.springframework.ai.chat.memory.ChatMemoryRepository;
import org.springframework.ai.chat.memory.MessageWindowChatMemory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Bean wiring of the conversation memory ({@link ChatMemory}/{@link MessageWindowChatMemory}). */
@Configuration
public class ConversationMemoryConfiguration {

  /**
   * The window width is {@link QueryProperties#conversationWindowMessages()}; this bean is the only
   * thing that bounds a conversation.
   */
  @Bean
  ChatMemory chatMemory(
      ChatMemoryRepository chatMemoryRepository, QueryProperties queryProperties) {
    return MessageWindowChatMemory.builder()
        .chatMemoryRepository(chatMemoryRepository)
        .maxMessages(queryProperties.conversationWindowMessages())
        .build();
  }
}
