package io.opaa.indexing.source.confluence;

import java.time.Instant;
import java.util.List;

/**
 * A fully fetched page, body in Confluence's {@code storage} representation for both editions.
 *
 * @param ancestorTitles titles from the top-level ancestor down to the parent; empty for a root
 *     page
 * @param pageUrl the title-free URL identifying the page (ADR-0023, Entscheidung 4)
 * @param lastModified when this version was created; {@code null} if the instance did not say
 */
public record ConfluencePage(
    String id,
    String spaceKey,
    String title,
    int version,
    ConfluencePageStatus status,
    List<String> ancestorTitles,
    String storageBody,
    String pageUrl,
    Instant lastModified) {

  public ConfluencePage {
    ancestorTitles = List.copyOf(ancestorTitles);
  }
}
