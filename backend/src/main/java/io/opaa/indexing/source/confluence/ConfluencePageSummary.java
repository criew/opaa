package io.opaa.indexing.source.confluence;

/**
 * A page as a listing returns it, <em>without body</em> (ADR-0023).
 *
 * @param parentId {@code null} for a space's root page
 * @param version the change marker compared before any body is fetched
 */
public record ConfluencePageSummary(
    String id, String spaceKey, String title, int version, String parentId) {}
