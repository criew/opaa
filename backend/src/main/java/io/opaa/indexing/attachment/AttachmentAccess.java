package io.opaa.indexing.attachment;

import io.opaa.indexing.job.IndexingEventSink;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.SourceDocumentContext;
import io.opaa.sourceaccess.RateLimitListener;

/**
 * The source-agnostic slice of a connector run {@code AttachmentIndexer} needs (ADR-0022,
 * Entscheidung 8). Declared against the narrow {@link IndexingEventSink} and {@link
 * AttachmentProgressSink}, so a caller without a run of its own (an upload) can supply a
 * lightweight implementation.
 */
public interface AttachmentAccess {

  KnowledgeLibrary targetLibrary();

  IndexingEventSink events();

  AttachmentProgressSink progress();

  /**
   * Marks the run as having deferred or failed at least one item - the caller's own contract
   * decides what that suppresses (for RSS: persisting the feed's conditional-GET state, see {@code
   * RssFeedIndexingExecutor#execute}).
   */
  void markDeferred();

  /**
   * Called once per attachment encountered in the parent at any depth - created, unchanged or
   * failed - so a caller reconciling by path keeps it (ADR-0022, Entscheidung 3); only an
   * attachment removed from its parent goes unreported. {@code reprocessed} is {@code false} when
   * its content was not re-parsed, so its existing children must be preserved from the database.
   * Default no-op.
   */
  default void recordIndexedAttachment(String filePath, boolean reprocessed) {}

  /**
   * Where inside its source the parent document sits (ADR-0023) - inherited by every attachment
   * {@code AttachmentIndexer} stores through this access, at any nesting depth: a Confluence
   * attachment carries its page's space and hierarchy path, so the run protocol, the citation and
   * the chunk context can name them. Default {@link SourceDocumentContext#NONE} for every source
   * without such a notion (RSS, Mail, HTTP_DIRECTORY, an upload).
   */
  default SourceDocumentContext sourceContext() {
    return SourceDocumentContext.NONE;
  }

  /**
   * What every download the attachment path performs for this run counts on and is bounded by - the
   * run's request meter and budget. Default {@link RateLimitListener#NONE} for a caller without a
   * run of its own.
   */
  default RateLimitListener rateLimitListener() {
    return RateLimitListener.NONE;
  }
}
