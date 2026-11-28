package io.opaa.indexing.job;

import io.opaa.format.SupportedDocumentFormats;
import io.opaa.knowledge.SourceType;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Reports documents a run rejected for an unsupported format as skipped, so they count towards the
 * total.
 */
public final class RejectedDocumentReporter {

  private static final Logger log = LoggerFactory.getLogger(RejectedDocumentReporter.class);

  private RejectedDocumentReporter() {}

  /**
   * Logs every rejected document name, naming the run's {@code sourceType} and {@code location}
   * (directory path or URL), and returns how many there were. {@code supportedFormats} names what
   * would have been accepted - derived from the registered formats, never a list of its own.
   */
  public static int reportRejected(
      SourceType sourceType,
      String location,
      List<String> rejectedNames,
      SupportedDocumentFormats supportedFormats) {
    if (rejectedNames.isEmpty()) {
      return 0;
    }
    log.warn(
        "[{}] Rejected {} document(s) from {} because of an unsupported format (supported: {}):"
            + " {}",
        sourceType,
        rejectedNames.size(),
        location,
        supportedFormats.extensions(),
        rejectedNames);
    return rejectedNames.size();
  }
}
