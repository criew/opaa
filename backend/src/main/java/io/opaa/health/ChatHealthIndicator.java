package io.opaa.health;

import io.opaa.llm.ActiveChatModelDescription;
import io.opaa.llm.ActiveChatModelResolver;
import io.opaa.llm.NoActiveChatModelException;
import io.opaa.observability.LocalHealthGroup;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.stereotype.Component;

/**
 * Reports the systemwide active chat model via {@link
 * ActiveChatModelResolver#resolveDescription()}, without contacting the model or needing the
 * settings encryption key. Without an active model: {@code UNKNOWN} with {@code chatModel:
 * NOT_CONFIGURED}.
 */
@Component
@ConditionalOnProperty(name = "management.health.chat.enabled", matchIfMissing = true)
public class ChatHealthIndicator implements HealthIndicator, LocalHealthGroup {

  private final ActiveChatModelResolver activeChatModelResolver;

  public ChatHealthIndicator(ActiveChatModelResolver activeChatModelResolver) {
    this.activeChatModelResolver = activeChatModelResolver;
  }

  @Override
  public Health health() {
    try {
      ActiveChatModelDescription description = activeChatModelResolver.resolveDescription();
      return Health.up()
          .withDetail("baseUrl", description.baseUrl())
          .withDetail("modelIdentifier", description.modelIdentifier())
          .build();
    } catch (NoActiveChatModelException e) {
      return Health.unknown()
          .withDetail("chatModel", EmbeddingsHealthIndicator.NOT_CONFIGURED)
          .build();
    } catch (Exception e) {
      return Health.down(e).build();
    }
  }

  @Override
  public String healthGroup() {
    return ModelHealthGroupsConfiguration.CHAT_GROUP;
  }
}
