package io.opaa.indexing.run;

import io.opaa.indexing.attachment.AttachmentAccess;
import io.opaa.indexing.attachment.AttachmentProgressSink;
import io.opaa.indexing.job.IndexingEventSink;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.SourceDocumentContext;

/**
 * {@link AttachmentAccess} of a run reconciling by absence (ADR-0022, Entscheidung 8): reported
 * attachments enter the reconciliation set and inherit {@code context}. {@link #markDeferred()}
 * suppresses nothing; a quota-rejected attachment counted on {@link #progress()} leaves the parent's
 * change marker unset.
 */
public final class ReconcilingAttachmentAccess implements AttachmentAccess {

  private final IndexingRun run;
  private final SourceDocumentContext context;

  ReconcilingAttachmentAccess(IndexingRun run, SourceDocumentContext context) {
    this.run = run;
    this.context = context;
  }

  @Override
  public KnowledgeLibrary targetLibrary() {
    return run.library();
  }

  @Override
  public IndexingEventSink events() {
    return run.events();
  }

  @Override
  public AttachmentProgressSink progress() {
    return run.progress();
  }

  @Override
  public void markDeferred() {
    // See this class' own Javadoc.
  }

  @Override
  public void recordIndexedAttachment(String filePath, boolean reprocessed) {
    if (reprocessed) {
      run.markReprocessed(filePath);
    } else {
      run.markPresent(filePath);
    }
  }

  @Override
  public SourceDocumentContext sourceContext() {
    return context;
  }
}
