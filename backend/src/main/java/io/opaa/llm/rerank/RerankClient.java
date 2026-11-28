package io.opaa.llm.rerank;

import io.micrometer.core.instrument.MeterRegistry;
import io.opaa.compliance.DataFlow;
import io.opaa.llm.ModelEndpointAccess;
import io.opaa.llm.ModelRoleHttp;
import io.opaa.llm.OptionalRoleStatus;
import io.opaa.observability.MeteredHttpClient;
import io.opaa.observability.OutboundMetrics;
import io.opaa.observability.OutboundPathClass;
import io.opaa.observability.OutboundTarget;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicReference;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Calls {@code POST {baseUrl}/rerank} (ADR-0067). Tries {@code {model, query, documents}}, falls
 * back to {@code {query, texts}} on schema rejection and remembers it per process; reads either
 * response. The read is bounded in bytes ({@link #MAX_RESPONSE_BYTES}), entries, indices and
 * wall-clock time (body on a separate thread with the rest of {@link RerankProperties#timeout()});
 * every breach is a {@link RerankUnavailableException}. The key is only in the {@code
 * Authorization} header; no redirects.
 */
@DataFlow("rerank-model")
@Component
public class RerankClient {

  /** Short enough that an unreachable endpoint degrades a query rather than stalling it. */
  private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(10);

  /**
   * The most this client reads from a rerank response. A well-behaved answer is two numbers per
   * candidate and {@code opaa.query.rerank-candidate-count} is capped at 200, so a few kilobytes;
   * the headroom covers an endpoint that echoes the submitted texts back despite being asked not
   * to. Anything beyond is not a large ranking, it is a broken or hostile endpoint.
   */
  static final int MAX_RESPONSE_BYTES = 4 * 1024 * 1024;

  private final ObjectMapper objectMapper;

  /**
   * Which spelling the configured endpoint speaks, learned from the first successful call. One
   * installation has one rerank role, so one remembered value per instance is enough (ADR-0053); a
   * changed endpoint costs one further negotiation, not a wrong request forever.
   */
  private final AtomicReference<Dialect> dialect = new AtomicReference<>();

  /**
   * One client for the whole application, not one per call: reranking is on the path of every query
   * of an installation that switched it on, and a fresh TCP (and TLS) handshake per query is both
   * wasted latency and, against a busy endpoint, a connect timeout waiting to happen. Redirects are
   * never followed, so the {@code Authorization} header cannot be replayed to an address this class
   * never validated.
   */
  private final HttpClient httpClient =
      HttpClient.newBuilder()
          .connectTimeout(CONNECT_TIMEOUT)
          .followRedirects(HttpClient.Redirect.NEVER)
          .build();

  /**
   * Reads response bodies under a deadline on virtual threads; a stalled read is unblocked by
   * closing its stream ({@link #readBounded(InputStream, Duration)}).
   */
  private final ExecutorService bodyReadExecutor = Executors.newVirtualThreadPerTaskExecutor();

  /**
   * The same client, measured in {@code opaa.outbound.requests}: a query's call as interactive, a
   * probe by the thread it runs on (the schedule, or an administrator testing a draft).
   */
  private final HttpClient queryClient;

  private final HttpClient probeClient;

  public RerankClient(ObjectMapper objectMapper, MeterRegistry meterRegistry) {
    this.objectMapper = objectMapper;
    OutboundMetrics metrics = new OutboundMetrics(meterRegistry, OutboundTarget.RERANK, null);
    this.queryClient = MeteredHttpClient.of(httpClient, metrics, OutboundPathClass.INTERACTIVE);
    this.probeClient = MeteredHttpClient.of(httpClient, metrics);
  }

  @PreDestroy
  void closeHttpClient() {
    httpClient.close();
    bodyReadExecutor.close();
  }

  /**
   * One candidate's score as the reranker returned it.
   *
   * @param index position of the candidate in the request's {@code documents} list.
   * @param score the reranker's relevance score. Comparable only within one response - never with a
   *     similarity or a fusion score.
   */
  public record ScoredCandidate(int index, double score) {}

  /** The two field namings of the same endpoint - see this class's Javadoc. */
  enum Dialect {
    /** {@code {model, query, documents, top_n}} - Cohere, Jina, vLLM, Infinity. */
    COHERE,
    /** {@code {query, texts}} - Text Embeddings Inference. */
    TEXTS;

    Dialect other() {
      return this == COHERE ? TEXTS : COHERE;
    }
  }

  /**
   * Signals that the endpoint could not be used for this call. The message is technical and English
   * - it ends up in {@link OptionalRoleStatus#diagnostic()}, whose German wording is the presenting
   * layer's business - and it never contains the access key.
   */
  public static class RerankUnavailableException extends RuntimeException {
    public RerankUnavailableException(String message) {
      super(message);
    }

    public RerankUnavailableException(String message, Throwable cause) {
      super(message, cause);
    }
  }

  /**
   * The request ran into {@link RerankProperties#timeout()} before the endpoint answered - distinct
   * from every other {@link RerankUnavailableException}, whose causes (refused connection, unknown
   * host, TLS failure) mean the endpoint could not be reached at all. A timeout means the opposite:
   * something answered the connection, it simply did not finish within budget - a CPU reranker
   * under its normal candidate load is the expected case, not a failure of the same kind.
   */
  public static class RerankTimeoutException extends RerankUnavailableException {
    public RerankTimeoutException(String message, Throwable cause) {
      super(message, cause);
    }
  }

  /**
   * Scores {@code documents} against {@code query}.
   *
   * @return the scored documents by descending score; may be fewer than given
   * @throws RerankUnavailableException when unreachable, refused or the answer is no readable
   *     ranking
   */
  public List<ScoredCandidate> rerank(
      RerankEndpoint endpoint, Duration timeout, String query, List<String> documents) {
    return rerank(endpoint, timeout, query, documents, true);
  }

  /**
   * Both spellings share {@code timeout}: the second request gets what the first left. Only a real
   * call remembers the spelling, so a probe of a draft endpoint cannot teach the configured one.
   */
  private List<ScoredCandidate> rerank(
      RerankEndpoint endpoint,
      Duration timeout,
      String query,
      List<String> documents,
      boolean learnDialect) {
    if (documents.isEmpty()) {
      return List.of();
    }
    long startNanos = System.nanoTime();
    Dialect known = dialect.get();
    Dialect first = known == null ? Dialect.COHERE : known;
    try {
      List<ScoredCandidate> scored =
          send(
              learnDialect ? queryClient : probeClient, endpoint, timeout, query, documents, first);
      if (learnDialect) {
        dialect.set(first);
      }
      return scored;
    } catch (SchemaMismatchException e) {
      Duration remaining = timeout.minus(Duration.ofNanos(System.nanoTime() - startNanos));
      if (remaining.isNegative() || remaining.isZero()) {
        throw new RerankTimeoutException("no time left for the second request spelling", e);
      }
      Dialect fallback = first.other();
      List<ScoredCandidate> scored =
          send(
              learnDialect ? queryClient : probeClient,
              endpoint,
              remaining,
              query,
              documents,
              fallback);
      if (learnDialect) {
        dialect.set(fallback);
      }
      return scored;
    }
  }

  private List<ScoredCandidate> send(
      HttpClient client,
      RerankEndpoint endpoint,
      Duration timeout,
      String query,
      List<String> documents,
      Dialect dialect) {
    URI uri = rerankUri(endpoint.baseUrl());
    String body = requestBody(endpoint.model(), query, documents, dialect);
    HttpRequest.Builder request =
        HttpRequest.newBuilder(uri)
            .timeout(timeout)
            .header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8));
    if (StringUtils.hasText(endpoint.apiKey())) {
      request.header(
          "Authorization", "Bearer " + ModelEndpointAccess.headerSafe(endpoint.apiKey()));
    }

    // nanoTime, not Instant/currentTimeMillis: a wall-clock jump (e.g. an NTP correction) must not
    // distort the budget carved out for the body read below.
    long callStartNanos = System.nanoTime();
    try {
      HttpResponse<InputStream> response =
          client.send(request.build(), HttpResponse.BodyHandlers.ofInputStream());
      try (InputStream responseBody = response.body()) {
        if (response.statusCode() == 400 || response.statusCode() == 422) {
          throw new SchemaMismatchException(describeStatus(response.statusCode()));
        }
        if (response.statusCode() != 200) {
          throw new RerankUnavailableException(describeStatus(response.statusCode()));
        }
        Duration elapsed = Duration.ofNanos(System.nanoTime() - callStartNanos);
        Duration remaining = timeout.minus(elapsed);
        return parse(readBounded(responseBody, remaining), documents.size());
      }
    } catch (IOException e) {
      String message = describeConnectionError(e);
      if (isRequestTimeout(e)) {
        throw new RerankTimeoutException(message, e);
      }
      throw new RerankUnavailableException(message, e);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new RerankUnavailableException("the call was interrupted", e);
    }
  }

  /**
   * A probe's outcome, carrying whether the failure was a timeout rather than a genuinely
   * unreachable endpoint - see {@link RerankTimeoutException}.
   */
  public record ProbeFailure(String message, boolean timedOut) {}

  /**
   * Probes the endpoint with a single, minimal document - the same request shape a real call uses,
   * because an endpoint that answers a health check but rejects a rerank request is not usable.
   *
   * @return the failure, or {@code null} when the endpoint answered.
   */
  public ProbeFailure probe(RerankEndpoint endpoint, Duration timeout) {
    try {
      rerank(endpoint, timeout, "Ping", List.of("Ping"), false);
      return null;
    } catch (RerankTimeoutException e) {
      return new ProbeFailure(e.getMessage(), true);
    } catch (RerankUnavailableException e) {
      return new ProbeFailure(e.getMessage(), false);
    }
  }

  /**
   * Reads the body on {@link #bodyReadExecutor} within {@code remaining} (an already spent budget
   * is a timeout). A breach closes {@code body}, dropping the connection and freeing the reading
   * thread.
   */
  private String readBounded(InputStream body, Duration remaining) throws IOException {
    if (remaining.isNegative() || remaining.isZero()) {
      closeQuietly(body);
      throw new SocketTimeoutException("no time left to read the response body");
    }
    Future<String> read = bodyReadExecutor.submit(() -> readBoundedBytes(body));
    try {
      return read.get(remaining.toMillis(), TimeUnit.MILLISECONDS);
    } catch (TimeoutException e) {
      read.cancel(true);
      closeQuietly(body);
      throw new SocketTimeoutException("timed out reading the response body");
    } catch (ExecutionException e) {
      Throwable cause = e.getCause();
      if (cause instanceof IOException io) {
        throw io;
      }
      if (cause instanceof RuntimeException runtime) {
        throw runtime;
      }
      throw new IOException("failed reading the response body", cause);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      closeQuietly(body);
      throw new InterruptedIOException("interrupted while reading the response body");
    }
  }

  private static void closeQuietly(InputStream body) {
    try {
      body.close();
    } catch (IOException ignored) {
      // The read is being abandoned anyway; a failure to close carries no further information.
    }
  }

  /**
   * Reads at most {@link #MAX_RESPONSE_BYTES} of the body and refuses anything longer, rather than
   * materializing whatever the endpoint decides to send. The stream is closed by the caller's
   * try-with-resources, which also discards the remainder of an over-long response unread.
   */
  private static String readBoundedBytes(InputStream body) throws IOException {
    byte[] bytes = body.readNBytes(MAX_RESPONSE_BYTES + 1);
    if (bytes.length > MAX_RESPONSE_BYTES) {
      throw new RerankUnavailableException(
          "endpoint response exceeds the " + MAX_RESPONSE_BYTES + " byte limit this client reads");
    }
    return new String(bytes, StandardCharsets.UTF_8);
  }

  private static URI rerankUri(String baseUrl) {
    return ModelRoleHttp.endpointUri(
        baseUrl,
        "/rerank",
        (message, cause) ->
            cause == null
                ? new RerankUnavailableException(message)
                : new RerankUnavailableException(message, cause));
  }

  private String requestBody(String model, String query, List<String> documents, Dialect dialect) {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("query", query);
    if (dialect == Dialect.COHERE) {
      body.put("model", model);
      body.put("documents", documents);
      // Every candidate must come back scored: the stage decides the cut, not the endpoint.
      body.put("top_n", documents.size());
    } else {
      body.put("texts", documents);
      body.put("return_text", false);
    }
    try {
      return objectMapper.writeValueAsString(body);
    } catch (JacksonException e) {
      throw new IllegalStateException("failed to build the rerank request body", e);
    }
  }

  /**
   * Reads the ranking from {@code results} or a bare array, score as {@code relevance_score} or
   * {@code score}. Refuses more entries than candidates or no valid entry; drops out-of-range
   * indices; the caller keeps the first of repeated indices.
   */
  private List<ScoredCandidate> parse(String responseBody, int documentCount) {
    JsonNode root;
    try {
      root = objectMapper.readTree(responseBody);
    } catch (JacksonException e) {
      throw new RerankUnavailableException("endpoint response is not valid JSON", e);
    }
    JsonNode entries = root.isArray() ? root : root.path("results");
    if (!entries.isArray()) {
      throw new RerankUnavailableException("endpoint response contains no result list");
    }
    if (entries.size() > documentCount) {
      throw new RerankUnavailableException(
          "endpoint response contains "
              + entries.size()
              + " ranking entries for "
              + documentCount
              + " submitted candidate(s)");
    }
    List<ScoredCandidate> scored = new ArrayList<>(entries.size());
    for (JsonNode entry : entries) {
      JsonNode indexNode = entry.path("index");
      JsonNode scoreNode =
          entry.has("relevance_score") ? entry.path("relevance_score") : entry.path("score");
      if (!indexNode.isNumber() || !scoreNode.isNumber()) {
        throw new RerankUnavailableException(
            "endpoint response contains an entry without an index or a score");
      }
      int index = indexNode.intValue();
      if (index < 0 || index >= documentCount) {
        continue;
      }
      scored.add(new ScoredCandidate(index, scoreNode.doubleValue()));
    }
    if (scored.isEmpty() && !entries.isEmpty()) {
      throw new RerankUnavailableException(
          "endpoint response names no candidate that was submitted; every index was out of range");
    }
    scored.sort((left, right) -> Double.compare(right.score(), left.score()));
    return List.copyOf(scored);
  }

  /** A rejection of the request's field naming, not of the request itself - see {@link Dialect}. */
  private static class SchemaMismatchException extends RerankUnavailableException {
    SchemaMismatchException(String message) {
      super(message);
    }
  }

  /** 400 and 422 are the schema rejections the dialect negotiation falls back on. */
  private static final Map<Integer, String> ROLE_STATUS_TEXTS =
      Map.of(
          400, "HTTP 400: the endpoint rejected the request",
          422, "HTTP 422: the endpoint rejected the request");

  private static String describeStatus(int status) {
    return ModelRoleHttp.describeStatus(status, "rerank", ROLE_STATUS_TEXTS);
  }

  private static String describeConnectionError(IOException e) {
    return ModelRoleHttp.describeConnectionError(
        e, "connection attempt timed out (endpoint did not accept the connection)");
  }

  /**
   * Whether {@code e} is the request running past {@link RerankProperties#timeout()}, see {@link
   * ModelRoleHttp#isRequestTimeout}: a CPU reranker that did not finish in time, not an unreachable
   * endpoint.
   */
  static boolean isRequestTimeout(IOException e) {
    return ModelRoleHttp.isRequestTimeout(e);
  }
}
