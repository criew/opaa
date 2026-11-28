package io.opaa.indexing.attachment;

import io.opaa.indexing.job.IndexingEventSink;
import io.opaa.knowledge.KnowledgeLibrary;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * {@link AttachmentAccess} for a caller without a run (an upload, the pipeline re-index): events
 * are only logged, progress and {@link #markDeferred()} are no-ops; a lost attachment is retried
 * when its parent is processed again.
 */
public record StandaloneAttachmentAccess(KnowledgeLibrary targetLibrary, String logContext)
    implements AttachmentAccess {

  private static final Logger log = LoggerFactory.getLogger(StandaloneAttachmentAccess.class);

  @Override
  public IndexingEventSink events() {
    return (category, message, reference) ->
        log.info("{} attachment event [{}]: {} ({})", logContext, category, message, reference);
  }

  @Override
  public AttachmentProgressSink progress() {
    return outcome -> {};
  }

  @Override
  public void markDeferred() {
    // See this class' own Javadoc.
  }
}
