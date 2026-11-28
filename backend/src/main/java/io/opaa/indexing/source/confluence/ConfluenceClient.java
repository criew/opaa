package io.opaa.indexing.source.confluence;

import io.opaa.sourceaccess.BoundedDownloader;
import io.opaa.sourceaccess.SourceRequestMeter;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Port of every Confluence run, connection test and space listing (ADR-0023, Entscheidung 2), one
 * adapter per {@link ConfluenceEdition}; bound to one library's connection, not thread-safe.
 * Contract ({@code ConfluenceClientContractTest}): listings never return bodies, pagination follows
 * {@code _links.next} bounded and same-origin, {@code 429} slows down instead of failing, and no
 * exception or log line carries credentials.
 */
public interface ConfluenceClient {

  ConfluenceEdition edition();

  /**
   * Verifies the credentials with the cheapest authenticated call. Every listing path calls this
   * first, since Data Center serves a revoked token anonymously with 200 and an empty listing must
   * not become a deletion finding (ADR-0023, Entscheidung 4).
   *
   * @throws ConfluenceAccessException.Authentication when the instance rejects them
   * @throws ConfluenceAccessException.EditionMismatch when the instance is not this client's
   *     edition
   */
  void verifyCredentials() throws ConfluenceAccessException, InterruptedException;

  /** Every space the credentials may see, fully paginated, in the instance's order. */
  List<ConfluenceSpace> listSpaces() throws ConfluenceAccessException, InterruptedException;

  /**
   * {@link #listSpaces()} without archived spaces ({@code status=current}) - what "Alle Spaces"
   * resolves to.
   */
  List<ConfluenceSpace> listCurrentSpaces() throws ConfluenceAccessException, InterruptedException;

  /**
   * Every current page of {@code spaceKey}, fully paginated, without bodies.
   *
   * @throws ConfluenceAccessException.Forbidden when the instance refuses the space ({@code 403})
   * @throws ConfluenceAccessException.NotFound when the space is not shown; both mean "not
   *     readable", never "empty"
   */
  List<ConfluencePageSummary> listPages(String spaceKey)
      throws ConfluenceAccessException, InterruptedException;

  /**
   * One page with body, ancestors and status; a trashed page comes back as {@link
   * ConfluencePageStatus#TRASHED}, the finding a deletion needs (ADR-0023, Entscheidung 4). Empty
   * on {@code 404}, which is no finding.
   *
   * @throws ConfluenceAccessException.Forbidden on an explicit {@code 403}
   */
  Optional<ConfluencePage> fetchPage(String pageId)
      throws ConfluenceAccessException, InterruptedException;

  /** Attachments of a page, fully paginated, without contents. */
  List<ConfluenceAttachment> listAttachments(String pageId)
      throws ConfluenceAccessException, InterruptedException;

  /**
   * Downloads an attachment into a temporary file, bounded by {@code maxBytes}. A {@code 403}/
   * {@code 404} answer surfaces as {@link ConfluenceAccessException.Forbidden}/{@link
   * ConfluenceAccessException.NotFound}, not as "unreachable".
   *
   * @throws BoundedDownloader.AttachmentTooLargeException when the content exceeds {@code maxBytes}
   */
  BoundedDownloader.DownloadedFile downloadAttachment(
      ConfluenceAttachment attachment, long maxBytes)
      throws ConfluenceAccessException, InterruptedException;

  /** {@link #downloadAttachment(ConfluenceAttachment, long)} bounded by the configured maximum. */
  BoundedDownloader.DownloadedFile downloadAttachment(ConfluenceAttachment attachment)
      throws ConfluenceAccessException, InterruptedException;

  /**
   * The pages in {@code spaceKeys} modified at or after {@code since}, via CQL, fully paginated -
   * identifiers, titles, space keys and versions, never bodies, since the version is what lets a
   * caller skip an unchanged page before any body fetch. The window is sent as a relative {@code
   * now("-Nm")}, so the instance evaluates it in its own clock and time zone.
   */
  List<ConfluencePageSummary> searchPagesModifiedSince(Set<String> spaceKeys, Instant since)
      throws ConfluenceAccessException, InterruptedException;

  /** The title-free page URL for this edition - identity and citation link of a page document. */
  String pageUrl(String spaceKey, String pageId);

  /** Request statistics of this client since creation - feeds run metrics. */
  SourceRequestMeter meter();
}
