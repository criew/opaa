package io.opaa.indexing.job;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Persistable;

/**
 * One skipped or rejected item or error a run recorded, deleted by cascade with its {@link
 * IndexingJob}. {@link #isNew()} is always {@code true}, so {@code save} needs no {@code SELECT}.
 */
@Entity
@Table(name = "indexing_run_events")
public class IndexingRunEvent implements Persistable<UUID> {

  @Id private UUID id;

  @Column(name = "job_id", nullable = false, updatable = false)
  private UUID jobId;

  @Enumerated(EnumType.STRING)
  @Column(name = "category", nullable = false, length = 30, updatable = false)
  private IndexingEventCategory category;

  @Column(name = "message", nullable = false, columnDefinition = "text", updatable = false)
  private String message;

  /**
   * The affected document name, file path or source URL - never the raw challenge/redirect target a
   * bot-protection page issued. Nullable: an event is not always about a single addressable item.
   */
  @Column(name = "reference", columnDefinition = "text", updatable = false)
  private String reference;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  protected IndexingRunEvent() {}

  public IndexingRunEvent(
      UUID jobId, IndexingEventCategory category, String message, String reference) {
    this.id = UUID.randomUUID();
    this.jobId = jobId;
    this.category = category;
    this.message = message;
    this.reference = reference;
    this.createdAt = Instant.now();
  }

  @Override
  public UUID getId() {
    return id;
  }

  /**
   * Always {@code true} - see the class Javadoc. There is no code path anywhere that loads an
   * {@code IndexingRunEvent} and passes it back to {@code save}.
   */
  @Override
  public boolean isNew() {
    return true;
  }

  public UUID getJobId() {
    return jobId;
  }

  public IndexingEventCategory getCategory() {
    return category;
  }

  public String getMessage() {
    return message;
  }

  public String getReference() {
    return reference;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }
}
