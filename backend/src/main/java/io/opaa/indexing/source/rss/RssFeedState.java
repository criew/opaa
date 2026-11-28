package io.opaa.indexing.source.rss;

import io.opaa.knowledge.Document;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.UUID;

/**
 * {@code ETag}/{@code Last-Modified} last seen per {@code (libraryId, feedUrl)} (ADR-0017), for the
 * conditional GET. Keyed per library and cascaded on its deletion, so a new library on the same feed
 * never inherits a stale row and a {@code 304} on its first run.
 */
@Entity
@Table(
    name = "rss_feed_state",
    uniqueConstraints =
        @UniqueConstraint(
            name = "uk_rss_feed_state_library_feed_url",
            columnNames = {"library_id", "feed_url"}))
public class RssFeedState {

  @Id private UUID id;

  @Column(name = "library_id", nullable = false)
  private UUID libraryId;

  @Column(name = "feed_url", nullable = false, length = 2000)
  private String feedUrl;

  @Column(name = "etag", columnDefinition = "text")
  private String etag;

  @Column(name = "last_modified", columnDefinition = "text")
  private String lastModified;

  /**
   * The {@link RssFeedSettings#fingerprint()} the feed's entries were last completely processed
   * under, {@code null} for the factory defaults.
   */
  @Column(name = "extraction_settings", columnDefinition = "text")
  private String extractionSettings;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  protected RssFeedState() {}

  public RssFeedState(UUID libraryId, String feedUrl, String etag, String lastModified) {
    this.id = UUID.randomUUID();
    this.libraryId = libraryId;
    this.feedUrl = feedUrl;
    this.etag = etag;
    this.lastModified = lastModified;
    this.updatedAt = Instant.now();
  }

  public UUID getId() {
    return id;
  }

  public UUID getLibraryId() {
    return libraryId;
  }

  public String getFeedUrl() {
    return feedUrl;
  }

  public String getEtag() {
    return etag;
  }

  public void setEtag(String etag) {
    this.etag = etag;
  }

  public String getLastModified() {
    return lastModified;
  }

  public void setLastModified(String lastModified) {
    this.lastModified = lastModified;
  }

  public String getExtractionSettings() {
    return extractionSettings;
  }

  public void setExtractionSettings(String extractionSettings) {
    this.extractionSettings = extractionSettings;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  public void setUpdatedAt(Instant updatedAt) {
    this.updatedAt = updatedAt;
  }
}
