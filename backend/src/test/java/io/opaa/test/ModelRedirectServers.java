package io.opaa.test;

import static org.assertj.core.api.Assertions.assertThat;

import com.openai.errors.UnexpectedStatusCodeException;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * A model endpoint ({@link #origin}) and a redirect target ({@link #target}) on {@code 127.0.0.1},
 * for proving that a model client follows no redirect. The target answers every request with the
 * body given at {@link #start}; the origin answers what the test registers on it.
 */
public final class ModelRedirectServers {

  public final ExecutorService serverThreads = Executors.newCachedThreadPool();
  public final AtomicInteger originRequests = new AtomicInteger();
  public final AtomicInteger targetRequests = new AtomicInteger();
  public HttpServer origin;
  public HttpServer target;

  public void start(String targetAnswer) throws IOException {
    origin = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    origin.setExecutor(serverThreads);
    origin.start();
    target = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    target.setExecutor(serverThreads);
    target.createContext(
        "/",
        exchange -> {
          targetRequests.incrementAndGet();
          exchange.getRequestBody().readAllBytes();
          HttpExchanges.json(exchange, 200, targetAnswer);
        });
    target.start();
  }

  public void stop() {
    origin.stop(0);
    target.stop(0);
    serverThreads.shutdownNow();
  }

  /** The origin answers every request with {@code status} and a {@code Location} on the target. */
  public void redirectEverything(int status) {
    String location = "http://127.0.0.1:" + target.getAddress().getPort();
    origin.createContext(
        "/",
        exchange -> {
          originRequests.incrementAndGet();
          exchange.getRequestBody().readAllBytes();
          exchange
              .getResponseHeaders()
              .add("Location", location + exchange.getRequestURI().getPath());
          exchange.getResponseHeaders().add("Content-Type", "application/json");
          byte[] body =
              "{\"geheim\": \"Inhalt der Weiterleitung\"}".getBytes(StandardCharsets.UTF_8);
          exchange.sendResponseHeaders(status, body.length);
          try (OutputStream out = exchange.getResponseBody()) {
            out.write(body);
          }
        });
  }

  public String originBaseUrl() {
    return "http://127.0.0.1:" + origin.getAddress().getPort() + "/v1";
  }

  /** The refusal arrives as the SDK's status exception, not as the fail-closed IOException. */
  public static void assertRefusedWithStatus(Throwable thrown, int status) {
    Throwable cause = thrown;
    while (cause != null && !(cause instanceof UnexpectedStatusCodeException)) {
      cause = cause.getCause();
    }
    assertThat(cause)
        .as("UnexpectedStatusCodeException in the cause chain of %s", thrown)
        .isInstanceOf(UnexpectedStatusCodeException.class);
    assertThat(((UnexpectedStatusCodeException) cause).statusCode()).isEqualTo(status);
  }
}
