package io.opaa.indexing.source.rss;

import java.time.Instant;
import java.util.Optional;

/**
 * One {@code <item>} of an RSS 2.0 feed. {@code link} is never blank (items without one are
 * skipped); {@code title}/{@code description} are {@code null} when absent; {@code publishedAt} is
 * empty when absent or unparseable (ADR-0017).
 */
public record RssFeedEntry(
    String title, String link, String description, Optional<Instant> publishedAt) {}
