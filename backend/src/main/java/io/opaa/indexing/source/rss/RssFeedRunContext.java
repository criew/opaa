package io.opaa.indexing.source.rss;

import io.opaa.indexing.attachment.AttachmentAccess;
import io.opaa.indexing.job.IndexingRunEventRecorder;
import io.opaa.indexing.spi.IndexingRunProgress;
import io.opaa.indexing.spi.RequestBudget;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.sourceaccess.RateLimitListener;
import io.opaa.sourceaccess.RedirectFollowingFetcher;
import java.net.URI;
import java.net.http.HttpClient;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Supplier;

/**
 * Everything one RSS run shares across entries and attachments. {@link #authHeaderFor} withholds
 * {@code Authorization} outside the feed's origin; {@link #authHeader} is asked before every
 * request. {@link #requestBudget} bounds every request of the run. {@link #anyEntryDeferred} is the
 * only mutable field, never reset, and decides whether the conditional-GET state may be saved.
 */
public record RssFeedRunContext(
    HttpClient httpClient,
    KnowledgeLibrary targetLibrary,
    Supplier<String> authHeader,
    String feedUrl,
    IndexingRunProgress progress,
    IndexingRunEventRecorder events,
    AtomicBoolean anyEntryDeferred,
    RequestBudget requestBudget,
    DetailPageExtractor.Extraction extraction,
    boolean reprocessing)
    implements AttachmentAccess {

  /** A run under the factory defaults whose stored entries need no reprocessing. */
  public RssFeedRunContext(
      HttpClient httpClient,
      KnowledgeLibrary targetLibrary,
      Supplier<String> authHeader,
      String feedUrl,
      IndexingRunProgress progress,
      IndexingRunEventRecorder events,
      AtomicBoolean anyEntryDeferred,
      RequestBudget requestBudget) {
    this(
        httpClient,
        targetLibrary,
        authHeader,
        feedUrl,
        progress,
        events,
        anyEntryDeferred,
        requestBudget,
        DetailPageExtractor.Extraction.of(RssFeedSettings.read(null)),
        false);
  }

  /** {@link AttachmentAccess#markDeferred()} - delegates to {@link #anyEntryDeferred}. */
  @Override
  public void markDeferred() {
    anyEntryDeferred.set(true);
  }

  @Override
  public RateLimitListener rateLimitListener() {
    return requestBudget;
  }

  /**
   * Restricts {@link #authHeader} to a request whose target shares the feed's own origin. Neither
   * {@code DetailPageExtractor} nor {@code BoundedDownloader#downloadBounded}'s own foreign-host
   * checks protect against the starting address of a request: both only compare a redirect hop
   * against the previous one, never against the feed itself. An unparseable {@code targetUrl} is
   * treated as foreign.
   */
  public String authHeaderFor(String targetUrl) {
    String header = authHeader == null ? null : authHeader.get();
    if (header == null) {
      return null;
    }
    return isSameOriginAsFeed(targetUrl) ? header : null;
  }

  private boolean isSameOriginAsFeed(String targetUrl) {
    try {
      return RedirectFollowingFetcher.sameOrigin(URI.create(feedUrl), URI.create(targetUrl));
    } catch (IllegalArgumentException e) {
      // An unparseable target URL is never trusted as same-origin.
      return false;
    }
  }
}
