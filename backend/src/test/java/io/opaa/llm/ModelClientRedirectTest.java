package io.opaa.llm;

import static io.opaa.test.ModelRedirectServers.assertRefusedWithStatus;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.observation.ObservationRegistry;
import io.opaa.instance.InvalidationBus;
import io.opaa.security.SettingsEncryptor;
import io.opaa.test.ModelRedirectServers;
import io.opaa.test.OutboundProxyRoute;
import io.opaa.test.RecordingHttpProxy;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.support.StaticListableBeanFactory;

/**
 * The runtime client of the chat role, built exactly as {@link ActiveChatModelResolver} builds it,
 * follows no redirect: the redirect target is never contacted, with or without an access key and
 * for the client with a request timeout. Proxy and timeout behaviour stay intact. OPAA's chat model
 * does not stream. The embedding client's counterpart is {@code
 * io.opaa.llm.embedding.EmbeddingClientRedirectTest}.
 */
class ModelClientRedirectTest {

  private static final String CHAT_COMPLETION =
      """
      {"id": "chatcmpl-test", "object": "chat.completion", "created": 1700000000,
       "model": "model-r",
       "choices": [{"index": 0, "message": {"role": "assistant", "content": "Vom Ziel"},
                    "finish_reason": "stop"}],
       "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2}}
      """;

  private final ModelRedirectServers servers = new ModelRedirectServers();
  private final CountDownLatch releaseHangingHandlers = new CountDownLatch(1);

  @BeforeEach
  void startServers() throws IOException {
    servers.start(CHAT_COMPLETION);
  }

  @AfterEach
  void stopServers() {
    releaseHangingHandlers.countDown();
    servers.stop();
  }

  // regression guard for the chat role: a 3xx never reaches an address the target check never saw
  @ParameterizedTest
  @ValueSource(ints = {301, 302, 303, 307, 308})
  void theChatClientFollowsNoRedirect(int status) {
    servers.redirectEverything(status);
    ChatClient client = chatResolver(servers.originBaseUrl(), "cipher").resolveChatClient();

    assertThatThrownBy(() -> client.prompt("vertraulicher Prompt").call().content())
        .satisfies(e -> assertRefusedWithStatus(e, status));

    assertThat(servers.targetRequests).hasValue(0);
    assertThat(servers.originRequests).hasValue(1);
  }

  @Test
  void theChatClientWithoutKeyFollowsNoRedirect() {
    servers.redirectEverything(307);
    ChatClient client = chatResolver(servers.originBaseUrl(), null).resolveChatClient();

    assertThatThrownBy(() -> client.prompt("vertraulicher Prompt").call().content()).isNotNull();

    assertThat(servers.targetRequests).hasValue(0);
  }

  @Test
  void theChatClientWithRequestTimeoutFollowsNoRedirect() {
    servers.redirectEverything(308);
    ChatClient client =
        chatResolver(servers.originBaseUrl(), "cipher").resolveChatClient(Duration.ofSeconds(30));

    assertThatThrownBy(() -> client.prompt("vertraulicher Prompt").call().content()).isNotNull();

    assertThat(servers.targetRequests).hasValue(0);
  }

  @Test
  void aRefusedRedirectNamesTheRedirectButNotTheLocation() {
    servers.redirectEverything(307);
    ChatClient client = chatResolver(servers.originBaseUrl(), "cipher").resolveChatClient();

    assertThatThrownBy(() -> client.prompt("vertraulicher Prompt").call().content())
        .hasStackTraceContaining("307")
        .hasStackTraceContaining("redirect")
        .satisfies(
            e ->
                assertThat(stackTraceOf(e))
                    .doesNotContain(String.valueOf(servers.target.getAddress().getPort())));
  }

  @Test
  void theChatClientStillTakesTheOutboundProxy() throws IOException {
    int port = servers.target.getAddress().getPort();
    try (RecordingHttpProxy proxy =
            new RecordingHttpProxy().route("models.invalid", servers.target.getAddress());
        OutboundProxyRoute route = OutboundProxyRoute.through(proxy.address())) {
      ChatClient client =
          chatResolver("http://models.invalid:" + port + "/v1", "cipher").resolveChatClient();

      String answer = client.prompt("Hallo").call().content();

      assertThat(answer).isEqualTo("Vom Ziel");
      assertThat(proxy.requests())
          .containsExactly("POST http://models.invalid:" + port + "/v1/chat/completions");
    }
  }

  @Test
  void theRequestTimeoutStillEndsAHangingCall() {
    servers.origin.createContext(
        "/v1/chat/completions",
        exchange -> {
          servers.originRequests.incrementAndGet();
          try {
            releaseHangingHandlers.await(60, TimeUnit.SECONDS);
          } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
          }
          exchange.close();
        });
    ChatClient client =
        chatResolver(servers.originBaseUrl(), "cipher").resolveChatClient(Duration.ofMillis(500));
    long started = System.nanoTime();

    assertThatThrownBy(() -> client.prompt("Hallo").call().content()).isNotNull();

    assertThat(Duration.ofNanos(System.nanoTime() - started)).isLessThan(Duration.ofSeconds(30));
  }

  private static ActiveChatModelResolver chatResolver(String baseUrl, String apiKeyCiphertext) {
    LlmModelRepository repository = mock(LlmModelRepository.class);
    when(repository.findAllByActiveTrue())
        .thenReturn(
            List.of(
                new LlmModel(
                    "Modell R", baseUrl, "model-r", BigDecimal.ZERO, 256, apiKeyCiphertext)));
    SettingsEncryptor encryptor = mock(SettingsEncryptor.class);
    when(encryptor.decrypt(eq("cipher"), any())).thenReturn("sk-geheim");
    return new ActiveChatModelResolver(
        repository,
        encryptor,
        provider(ObservationRegistry.class),
        provider(MeterRegistry.class),
        mock(InvalidationBus.class));
  }

  private static <T> ObjectProvider<T> provider(Class<T> type) {
    return new StaticListableBeanFactory().getBeanProvider(type);
  }

  private static String stackTraceOf(Throwable e) {
    java.io.StringWriter out = new java.io.StringWriter();
    e.printStackTrace(new java.io.PrintWriter(out));
    return out.toString();
  }
}
