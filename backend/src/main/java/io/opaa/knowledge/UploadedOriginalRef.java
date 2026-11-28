package io.opaa.knowledge;

import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * A reference to one uploaded original: organization, library and the opaque locator of {@code
 * documents.file_path}, which only the adapter may parse or build. Every store operation rejects a
 * locator outside the organization's and library's own area ({@link
 * UploadedOriginalStore#belongsToLibrary}).
 */
public record UploadedOriginalRef(UUID organizationId, UUID libraryId, String locator) {

  private static final Logger log = LoggerFactory.getLogger(UploadedOriginalRef.class);

  public UploadedOriginalRef {
    if (organizationId == null) {
      throw new IllegalArgumentException("organizationId is required");
    }
    if (libraryId == null) {
      throw new IllegalArgumentException("libraryId is required");
    }
    if (locator == null || locator.isBlank()) {
      throw new IllegalArgumentException("locator is required");
    }
  }

  /**
   * The reference to {@code document}'s uploaded original, or empty: only an {@code UPLOAD} row
   * with {@code file_path}, library and organization names one; any other row must never reach the
   * store. An {@code UPLOAD} row with a path but missing ids is logged, not thrown, so a delete
   * still removes the row.
   */
  public static Optional<UploadedOriginalRef> of(Document document) {
    if (!SourceType.UPLOAD.equals(document.getSourceType())
        || document.getFilePath() == null
        || document.getFilePath().isBlank()) {
      return Optional.empty();
    }
    if (document.getLibraryId() == null || document.getOrganizationId() == null) {
      log.warn(
          "Upload document {} names no library or organization; its stored original is left"
              + " untouched and stays behind for the orphan cleanup",
          document.getId());
      return Optional.empty();
    }
    return Optional.of(
        new UploadedOriginalRef(
            document.getOrganizationId(), document.getLibraryId(), document.getFilePath()));
  }
}
