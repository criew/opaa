package io.opaa.llm.web;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.opaa.auth.CurrentUser;
import io.opaa.llm.transcription.PersonalTranscriptionVocabularyService;
import io.opaa.llm.transcription.RealtimeTranscriptionClient;
import io.opaa.llm.transcription.RealtimeTranscriptionRole;
import io.opaa.llm.transcription.RealtimeTranscriptionRole.LiveSession;
import io.opaa.llm.transcription.RealtimeTranscriptionRole.RealtimeUnusableException;
import io.opaa.llm.transcription.RealtimeTranscriptionSlots;
import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.EnumMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.socket.BinaryMessage;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.BinaryWebSocketHandler;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.SessionLimitExceededException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * Live dictation of one person (ADR-0072): server {@code ready}, browser PCM16 frames and {@code
 * commit}, server {@code delta}, {@code done}, {@code error}; any error ends the session (the
 * browser falls back to batch). Audio and text are never stored or logged. Ends after {@link
 * #HARD_LIMIT}, {@link #IDLE_LIMIT} idle, too much audio or pace beyond {@link #PACE_FACTOR}/{@link
 * #PACE_ALLOWANCE}; after commit only {@link #DONE_LIMIT}, below the slot's {@code STALE_AFTER}.
 * Timers are per process (ADR-0053).
 */
class TranscriptionStreamHandler extends BinaryWebSocketHandler {

  /** The browser's two minutes of dictation plus room for the handshake and the last frames. */
  static final Duration HARD_LIMIT = Duration.ofSeconds(130);

  static final Duration IDLE_LIMIT = Duration.ofSeconds(30);
  static final Duration DONE_LIMIT = Duration.ofSeconds(15);

  /**
   * How much faster than real time the audio may arrive: a browser records in real time, so more is
   * a client feeding a file, which would turn one session into many sessions' worth of model time.
   */
  static final int PACE_FACTOR = 2;

  /** The audio a burst may carry ahead of the pace, for frames held back by the network. */
  static final Duration PACE_ALLOWANCE = Duration.ofSeconds(10);

  /** The largest audio frame accepted: one second of 24 kHz PCM16 with room to spare. */
  static final int MAX_FRAME_BYTES = 64 * 1024;

  /** The largest text message accepted; the browser sends only {@code commit}. */
  static final int MAX_TEXT_BYTES = 1024;

  /** Counts every session once at its end by {@link End}, naming no person (ADR-0071). */
  static final String SESSIONS_METRIC = "opaa.transcription.live.sessions";

  static final String CALLER_ATTRIBUTE = TranscriptionStreamHandler.class.getName() + ".caller";

  private static final Logger log = LoggerFactory.getLogger(TranscriptionStreamHandler.class);
  private static final Duration TICK = Duration.ofSeconds(1);

  private final RealtimeTranscriptionRole realtime;
  private final PersonalTranscriptionVocabularyService vocabularies;
  private final ObjectMapper json;
  private final Clock clock;
  private final ScheduledExecutorService timers;
  private final ExecutorService connector;
  private final Map<String, Live> sessions = new ConcurrentHashMap<>();
  private final Map<End, Counter> ends = new EnumMap<>(End.class);

  TranscriptionStreamHandler(
      RealtimeTranscriptionRole realtime,
      PersonalTranscriptionVocabularyService vocabularies,
      ObjectMapper json,
      Clock clock,
      ScheduledExecutorService timers,
      ExecutorService connector,
      MeterRegistry meterRegistry) {
    this.realtime = realtime;
    this.vocabularies = vocabularies;
    this.json = json;
    this.clock = clock;
    this.timers = timers;
    this.connector = connector;
    for (End end : End.values()) {
      ends.put(
          end,
          Counter.builder(SESSIONS_METRIC)
              .tag("end", end.tagValue())
              .description("Live dictation sessions by how they ended")
              .register(meterRegistry));
    }
  }

  /**
   * How a session ended, the {@code end} tag: {@code done} with the final text, a {@link Reason}
   * sent to the browser - {@code busy} split into {@code installation_busy} (every slot taken) and
   * {@code person_busy} (the person dictates already) -, {@code client_closed} when the browser
   * went first and {@code transport_error} when the socket failed.
   */
  enum End {
    DONE,
    UNAVAILABLE,
    INSTALLATION_BUSY,
    PERSON_BUSY,
    UPSTREAM,
    LIMIT,
    IDLE,
    PROTOCOL,
    CLIENT_CLOSED,
    TRANSPORT_ERROR;

    static End of(Reason reason) {
      return reason == Reason.BUSY ? INSTALLATION_BUSY : valueOf(reason.name());
    }

    String tagValue() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  /** Why a session ended with {@code error}; the browser shows no reason, it falls back. */
  enum Reason {
    UNAVAILABLE,
    BUSY,
    UPSTREAM,
    LIMIT,
    IDLE,
    PROTOCOL;

    String wire() {
      return name().toLowerCase(java.util.Locale.ROOT);
    }
  }

  /** The state of one browser session. */
  private final class Live implements RealtimeTranscriptionClient.Listener {

    private final WebSocketSession socket;
    private final Instant openedAt;
    private volatile Instant lastAudio;
    private volatile Instant committedAt;
    private long audioBytes;
    private volatile long maxAudioBytes;
    private volatile long bytesPerSecond;
    private volatile Instant readyAt;
    private volatile LiveSession upstream;
    private volatile boolean ended;
    private ScheduledFuture<?> tick;

    Live(WebSocketSession socket) {
      this.socket = socket;
      this.openedAt = clock.instant();
      this.lastAudio = openedAt;
    }

    @Override
    public void text(String text) {
      send(message("delta").put("text", text));
    }

    @Override
    public void done(String text) {
      send(message("done").put("text", text));
      end(CloseStatus.NORMAL, End.DONE);
    }

    @Override
    public void failed(String reason) {
      log.warn("Live transcription upstream failed: {}", reason);
      error(Reason.UPSTREAM);
    }

    void error(Reason reason) {
      error(reason, End.of(reason));
    }

    void error(Reason reason, End end) {
      send(message("error").put("reason", reason.wire()));
      end(CloseStatus.NORMAL, end);
    }

    void check() {
      LiveSession open = upstream;
      if (open != null) {
        open.upstream().ping();
      }
      Instant now = clock.instant();
      Instant committed = committedAt;
      if (committed != null) {
        if (Duration.between(committed, now).compareTo(DONE_LIMIT) >= 0) {
          error(Reason.UPSTREAM);
        }
      } else if (Duration.between(openedAt, now).compareTo(HARD_LIMIT) >= 0) {
        error(Reason.LIMIT);
      } else if (Duration.between(lastAudio, now).compareTo(IDLE_LIMIT) >= 0) {
        error(Reason.IDLE);
      }
    }

    synchronized void send(ObjectNode message) {
      if (ended || !socket.isOpen()) {
        return;
      }
      try {
        socket.sendMessage(new TextMessage(json.writeValueAsString(message)));
      } catch (IOException | IllegalStateException | SessionLimitExceededException e) {
        end(CloseStatus.SERVER_ERROR, End.TRANSPORT_ERROR);
      }
    }

    synchronized void end(CloseStatus status, End end) {
      if (ended) {
        return;
      }
      ended = true;
      ends.get(end).increment();
      release();
      try {
        socket.close(status);
      } catch (IOException e) {
        // The browser is gone; nothing is left to release.
      }
    }

    void release() {
      if (tick != null) {
        tick.cancel(false);
      }
      LiveSession open = upstream;
      upstream = null;
      if (open != null) {
        open.close();
      }
    }
  }

  @Override
  public void afterConnectionEstablished(WebSocketSession socket) {
    socket.setBinaryMessageSizeLimit(MAX_FRAME_BYTES);
    socket.setTextMessageSizeLimit(MAX_TEXT_BYTES);
    WebSocketSession guarded = new ConcurrentWebSocketSessionDecorator(socket, 10_000, 512 * 1024);
    Live live = new Live(guarded);
    sessions.put(socket.getId(), live);
    live.tick =
        timers.scheduleWithFixedDelay(
            live::check, TICK.toMillis(), TICK.toMillis(), TimeUnit.MILLISECONDS);
    CurrentUser caller = (CurrentUser) socket.getAttributes().get(CALLER_ATTRIBUTE);
    connector.execute(() -> connect(live, caller));
  }

  /** Opens the upstream off the container thread and tells the browser the sample rate. */
  private void connect(Live live, CurrentUser caller) {
    try {
      String personal = vocabularies.vocabularyOf(caller.id(), caller.organizationId());
      LiveSession session = realtime.open(caller.id(), personal, live);
      synchronized (live) {
        if (live.ended) {
          session.close();
          return;
        }
        live.bytesPerSecond = session.sampleRate() * 2L;
        live.maxAudioBytes = HARD_LIMIT.toSeconds() * live.bytesPerSecond;
        live.readyAt = clock.instant();
        live.upstream = session;
      }
      live.lastAudio = clock.instant();
      live.send(message("ready").put("sampleRate", session.sampleRate()));
    } catch (RealtimeUnusableException e) {
      if (e.refusal() == RealtimeTranscriptionSlots.Refusal.PERSON_BUSY) {
        live.error(Reason.BUSY, End.PERSON_BUSY);
      } else {
        live.error(e.busy() ? Reason.BUSY : Reason.UNAVAILABLE);
      }
    } catch (RealtimeTranscriptionClient.RealtimeUnavailableException e) {
      live.error(Reason.UPSTREAM);
    } catch (RuntimeException e) {
      log.warn("Live transcription could not be opened: {}", e.getClass().getSimpleName());
      live.error(Reason.UPSTREAM);
    }
  }

  @Override
  protected void handleBinaryMessage(WebSocketSession socket, BinaryMessage message) {
    Live live = sessions.get(socket.getId());
    if (live == null) {
      return;
    }
    LiveSession open = live.upstream;
    if (open == null || live.committedAt != null) {
      live.error(Reason.PROTOCOL);
      return;
    }
    byte[] frame = new byte[message.getPayloadLength()];
    message.getPayload().get(frame);
    live.audioBytes += frame.length;
    if (live.audioBytes > live.maxAudioBytes
        || aheadOfPace(live)
        || !open.upstream().audio(frame)) {
      live.error(Reason.LIMIT);
      return;
    }
    live.lastAudio = clock.instant();
  }

  /** Whether more audio arrived than {@link #PACE_FACTOR} times the time since {@code ready}. */
  private boolean aheadOfPace(Live live) {
    long elapsedMillis = Duration.between(live.readyAt, clock.instant()).toMillis();
    long allowedMillis = elapsedMillis * PACE_FACTOR + PACE_ALLOWANCE.toMillis();
    return live.audioBytes * 1000 > allowedMillis * live.bytesPerSecond;
  }

  @Override
  protected void handleTextMessage(WebSocketSession socket, TextMessage message) {
    Live live = sessions.get(socket.getId());
    if (live == null) {
      return;
    }
    String type;
    try {
      JsonNode node = json.readTree(message.getPayload());
      JsonNode value = node == null ? null : node.get("type");
      type = value == null ? "" : value.asString();
    } catch (JacksonException e) {
      type = "";
    }
    LiveSession open = live.upstream;
    if (!"commit".equals(type) || open == null || live.committedAt != null) {
      live.error(Reason.PROTOCOL);
      return;
    }
    live.committedAt = clock.instant();
    open.upstream().commit();
  }

  @Override
  public void handleTransportError(WebSocketSession socket, Throwable exception) {
    Live live = sessions.get(socket.getId());
    if (live != null) {
      live.end(CloseStatus.SERVER_ERROR, End.TRANSPORT_ERROR);
    }
  }

  @Override
  public void afterConnectionClosed(WebSocketSession socket, CloseStatus status) {
    Live live = sessions.remove(socket.getId());
    if (live != null) {
      synchronized (live) {
        if (!live.ended) {
          live.ended = true;
          ends.get(End.CLIENT_CLOSED).increment();
        }
        live.release();
      }
    }
  }

  private ObjectNode message(String type) {
    ObjectNode message = json.createObjectNode();
    message.put("type", type);
    return message;
  }
}
