package io.opaa.llm.embedding;

import static io.opaa.test.ModelRedirectServers.assertRefusedWithStatus;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.micrometer.observation.ObservationRegistry;
import io.opaa.test.HttpExchanges;
import io.opaa.test.ModelRedirectServers;
import java.io.IOException;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.beans.factory.support.StaticListableBeanFactory;

/**
 * The runtime client of the embedding role, built exactly as {@link OpenAiEmbeddingClientFactory}
 * builds it, follows no redirect: the redirect target is never contacted, with or without an access
 * key. The chat client's counterpart is {@code io.opaa.llm.ModelClientRedirectTest}.
 */
class EmbeddingClientRedirectTest {

  private static final String EMBEDDING =
      """
      {"object": "list", "model": "bge-m3",
       "data": [{"object": "embedding", "index": 0, "embedding": [0.1, 0.2, 0.3]}],
       "usage": {"prompt_tokens": 1, "total_tokens": 1}}
      """;

  private final ModelRedirectServers servers = new ModelRedirectServers();

  @BeforeEach
  void startServers() throws IOException {
    servers.start(EMBEDDING);
  }

  @AfterEach
  void stopServers() {
    servers.stop();
  }

  // regression guard for the embedding role: a 3xx never reaches an address the target check never
  // saw
  @ParameterizedTest
  @ValueSource(ints = {301, 302, 303, 307, 308})
  void theEmbeddingClientFollowsNoRedirect(int status) {
    servers.redirectEverything(status);
    EmbeddingModel client =
        embeddingClientFactory()
            .create(new EmbeddingEndpoint(servers.originBaseUrl(), "bge-m3", "sk-geheim", 2048));

    assertThatThrownBy(() -> client.embed("vertraulicher Text"))
        .satisfies(e -> assertRefusedWithStatus(e, status));

    assertThat(servers.targetRequests).hasValue(0);
    assertThat(servers.originRequests).hasValue(1);
  }

  @Test
  void theEmbeddingClientWithoutKeyFollowsNoRedirect() {
    servers.redirectEverything(307);
    EmbeddingModel client =
        embeddingClientFactory()
            .create(new EmbeddingEndpoint(servers.originBaseUrl(), "bge-m3", null, 2048));

    assertThatThrownBy(() -> client.embed("vertraulicher Text")).isNotNull();

    assertThat(servers.targetRequests).hasValue(0);
  }

  @Test
  void aRelativeRedirectOnTheSameServerIsNotFollowedEither() {
    AtomicInteger elsewhereRequests = new AtomicInteger();
    servers.origin.createContext(
        "/elsewhere",
        exchange -> {
          elsewhereRequests.incrementAndGet();
          exchange.getRequestBody().readAllBytes();
          HttpExchanges.json(exchange, 200, EMBEDDING);
        });
    servers.origin.createContext(
        "/v1",
        exchange -> {
          servers.originRequests.incrementAndGet();
          exchange.getRequestBody().readAllBytes();
          exchange.getResponseHeaders().add("Location", "/elsewhere/embeddings");
          exchange.sendResponseHeaders(307, -1);
          exchange.close();
        });
    EmbeddingModel client =
        embeddingClientFactory()
            .create(new EmbeddingEndpoint(servers.originBaseUrl(), "bge-m3", "sk-geheim", 2048));

    assertThatThrownBy(() -> client.embed("vertraulicher Text"))
        .satisfies(e -> assertRefusedWithStatus(e, 307));

    assertThat(elsewhereRequests).hasValue(0);
    assertThat(servers.originRequests).hasValue(1);
  }

  private static OpenAiEmbeddingClientFactory embeddingClientFactory() {
    return new OpenAiEmbeddingClientFactory(
        Duration.ofSeconds(30),
        new StaticListableBeanFactory().getBeanProvider(ObservationRegistry.class));
  }
}
