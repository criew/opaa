package io.opaa.indexing.source.rss;

import io.opaa.compliance.DataFlow;
import io.opaa.indexing.spi.IndexingRunFailedException;
import io.opaa.indexing.spi.RenewableCredential;
import io.opaa.indexing.spi.SourceCredentialsRejectedException;
import io.opaa.outbound.ProxyRefusal;
import io.opaa.security.TargetAddressValidator;
import io.opaa.sourceaccess.BoundedStreams;
import io.opaa.sourceaccess.RateLimitListener;
import io.opaa.sourceaccess.RedirectFollowingFetcher;
import io.opaa.sourceaccess.SourceRequestPolicy;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.http.HttpClient;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Feed transport of {@link RssFeedIndexingExecutor}: the conditional {@code GET} on the feed URL
 * (state per library and URL in {@link RssFeedState}), the bounded read, and saving that state once
 * a run accounted for every entry.
 */
@DataFlow("source-rss")
class FeedFetcher {

  private static final Logger log = LoggerFactory.getLogger(FeedFetcher.class);

  private final TargetAddressValidator targetAddressValidator;
  private final RssFeedStateRepository feedStateRepository;
  private final RssFeedParser feedParser;
  private final RssFeedProperties properties;
  private final SourceRequestPolicy requestPolicy;

  FeedFetcher(
      TargetAddressValidator targetAddressValidator,
      RssFeedStateRepository feedStateRepository,
      RssFeedParser feedParser,
      RssFeedProperties properties,
      SourceRequestPolicy requestPolicy) {
    this.targetAddressValidator = targetAddressValidator;
    this.feedStateRepository = feedStateRepository;
    this.feedParser = feedParser;
    this.properties = properties;
    this.requestPolicy = requestPolicy;
  }

  /**
   * The feed response and parsed entries {@link #fetchAndParse} hands back on success; {@code
   * reprocessing} when the feed state was saved under other extraction settings than the run's.
   */
  record LoadedFeed(
      HttpResponse<InputStream> feedResponse,
      List<RssFeedEntry> entries,
      boolean truncated,
      boolean reprocessing) {}

  /**
   * Fetches and parses {@code feedUrl}; {@code 304} returns empty, HTTP errors and unparseable or
   * oversized feeds throw {@link IndexingRunFailedException}. A {@code 401} retries once with a
   * renewed {@code authHeader}, else {@link SourceCredentialsRejectedException}. A state saved
   * under another {@code extractionFingerprint} (or none under own settings) sends no conditional
   * {@code GET}.
   */
  Optional<LoadedFeed> fetchAndParse(
      HttpClient httpClient,
      UUID libraryId,
      String feedUrl,
      RenewableCredential<String> authHeader,
      RateLimitListener rateLimitListener,
      String extractionFingerprint)
      throws IOException, InterruptedException {
    Optional<RssFeedState> storedState = findState(libraryId, feedUrl);
    boolean reprocessing =
        storedState
            .map(state -> !Objects.equals(state.getExtractionSettings(), extractionFingerprint))
            .orElse(extractionFingerprint != null);
    Optional<RssFeedState> feedState = reprocessing ? Optional.empty() : storedState;
    String sent = authHeader.get();
    HttpResponse<InputStream> feedResponse =
        fetchFeed(httpClient, feedUrl, feedState, sent, rateLimitListener);
    if (rejectedCredentials(feedResponse) && authHeader.renewedAfterRejection(sent)) {
      closeQuietly(feedResponse.body());
      feedResponse = fetchFeed(httpClient, feedUrl, feedState, authHeader.get(), rateLimitListener);
    }
    if (rejectedCredentials(feedResponse)) {
      closeQuietly(feedResponse.body());
      log.warn("RSS feed {} rejected the credentials (HTTP 401)", feedUrl);
      throw new SourceCredentialsRejectedException(
          "Der RSS-Feed hat die Zugangsdaten abgelehnt (HTTP 401). Bitte Benutzername und Passwort"
              + " prüfen.");
    }

    if (feedResponse.statusCode() == 304) {
      closeQuietly(feedResponse.body());
      log.info("RSS feed unchanged (304), ending run: {}", feedUrl);
      return Optional.empty();
    }
    if (feedResponse.statusCode() != 200) {
      closeQuietly(feedResponse.body());
      throw new IndexingRunFailedException(
          ProxyRefusal.statusMessage(
              feedResponse.statusCode(),
              "Der RSS-Feed konnte nicht abgerufen werden: HTTP " + feedResponse.statusCode()));
    }

    List<RssFeedEntry> entries;
    try (InputStream body = feedResponse.body()) {
      // bounded while streaming, never after the whole response has been downloaded
      byte[] feedBytes = BoundedStreams.readFully(body, properties.maxFeedSizeBytes());
      entries = feedParser.parse(new ByteArrayInputStream(feedBytes));
    } catch (RssFeedParseException e) {
      // German, user-facing message straight from the parser.
      log.warn("RSS feed did not parse: {}", feedUrl, e);
      throw new IndexingRunFailedException(e.getMessage(), e);
    } catch (BoundedStreams.LimitExceededException e) {
      throw new IndexingRunFailedException(
          "Der RSS-Feed überschreitet die zulässige Größe von "
              + properties.maxFeedSizeBytes()
              + " Byte.");
    }

    // Whether entries were deferred (truncated below, or skipped because the remote end
    // rejected/failed to hand over a detail page) decides whether the feed's ETag/Last-Modified
    // may be persisted at all - see the caller's own saveState call.
    boolean truncated = entries.size() > properties.maxEntries();
    if (truncated) {
      log.info(
          "RSS feed {} carries {} entries, processing only the first {} (opaa.indexing.rss.max-entries)",
          feedUrl,
          entries.size(),
          properties.maxEntries());
      entries = entries.subList(0, properties.maxEntries());
    }
    return Optional.of(new LoadedFeed(feedResponse, entries, truncated, reprocessing));
  }

  /** A {@code 401} to an {@code Authorization} the feed's own origin received. */
  private static boolean rejectedCredentials(HttpResponse<InputStream> response) {
    return response.statusCode() == 401 && RedirectFollowingFetcher.authorizationSent(response);
  }

  private static void closeQuietly(InputStream in) {
    try {
      in.close();
    } catch (IOException e) {
      log.debug("Failed to close response body", e);
    }
  }

  /**
   * Looks up the previous run's conditional-GET state for {@code (libraryId, feedUrl)} - keyed by
   * both, not {@code feedUrl} alone, since the same feed URL could in principle be configured on
   * two different libraries with independent state (see {@link RssFeedState}'s own Javadoc).
   */
  private Optional<RssFeedState> findState(UUID libraryId, String feedUrl) {
    return feedStateRepository.findByLibraryIdAndFeedUrl(libraryId, feedUrl);
  }

  /**
   * Conditional {@code GET} of {@code feedUrl}; off-origin redirects are followed with {@code
   * Authorization} dropped ({@link
   * RedirectFollowingFetcher.RedirectPolicy#DROP_AUTHORIZATION_OFF_ORIGIN}).
   */
  private HttpResponse<InputStream> fetchFeed(
      HttpClient httpClient,
      String feedUrl,
      Optional<RssFeedState> feedState,
      String authHeader,
      RateLimitListener rateLimitListener)
      throws IOException, InterruptedException {
    Map<String, String> headers = requestPolicy.headers(authHeader);
    feedState.ifPresent(
        state -> {
          if (state.getEtag() != null) {
            headers.put("If-None-Match", state.getEtag());
          }
          if (state.getLastModified() != null) {
            headers.put("If-Modified-Since", state.getLastModified());
          }
        });
    return RedirectFollowingFetcher.sendFollowingRedirects(
        httpClient,
        feedUrl,
        Duration.ofSeconds(60),
        headers,
        targetAddressValidator,
        RedirectFollowingFetcher.RedirectPolicy.DROP_AUTHORIZATION_OFF_ORIGIN,
        requestPolicy.rateLimitHandling(rateLimitListener));
  }

  /**
   * Persists {@code ETag}/{@code Last-Modified} with the {@code extractionFingerprint}. Call only
   * once the run accounted for every entry, else a later {@code 304} would hide a deferred entry
   * for good.
   */
  void saveState(
      UUID libraryId,
      String feedUrl,
      HttpResponse<InputStream> feedResponse,
      String extractionFingerprint) {
    String etag = feedResponse.headers().firstValue("ETag").orElse(null);
    String lastModified = feedResponse.headers().firstValue("Last-Modified").orElse(null);
    Optional<RssFeedState> stored =
        feedStateRepository.findByLibraryIdAndFeedUrl(libraryId, feedUrl);
    if (etag == null && lastModified == null && stored.isEmpty() && extractionFingerprint == null) {
      return;
    }
    RssFeedState state = stored.orElseGet(() -> new RssFeedState(libraryId, feedUrl, null, null));
    state.setEtag(etag);
    state.setLastModified(lastModified);
    state.setExtractionSettings(extractionFingerprint);
    state.setUpdatedAt(Instant.now());
    feedStateRepository.save(state);
  }

  /**
   * Records that a run read every entry under {@code extractionFingerprint} although it deferred or
   * failed some, leaving {@code ETag}/{@code Last-Modified} as they were: a later {@code 304} must
   * still not hide what was deferred, but the entries need no second read under the same settings.
   */
  void saveExtraction(UUID libraryId, String feedUrl, String extractionFingerprint) {
    RssFeedState state =
        feedStateRepository
            .findByLibraryIdAndFeedUrl(libraryId, feedUrl)
            .orElseGet(() -> new RssFeedState(libraryId, feedUrl, null, null));
    state.setExtractionSettings(extractionFingerprint);
    state.setUpdatedAt(Instant.now());
    feedStateRepository.save(state);
  }
}
