package io.opaa.externalaccess.token;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * One entry of a token's immutable library selection; only {@code extinguishedAt} may still be
 * written. The first call finding the library's release gone marks the entry, and no later release
 * undoes it (ADR-0035, Entscheidung 4); the entry stays visible. Equality is the library id alone.
 */
@Embeddable
public class ExternalAccessTokenLibrary {

  @Column(name = "library_id", nullable = false, updatable = false)
  private UUID libraryId;

  @Column(name = "extinguished_at")
  private Instant extinguishedAt;

  protected ExternalAccessTokenLibrary() {}

  ExternalAccessTokenLibrary(UUID libraryId) {
    this.libraryId = Objects.requireNonNull(libraryId, "libraryId");
  }

  public UUID getLibraryId() {
    return libraryId;
  }

  public Instant getExtinguishedAt() {
    return extinguishedAt;
  }

  /** Whether the entry still takes part in the effective view. */
  public boolean isLive() {
    return extinguishedAt == null;
  }

  /** Marks the entry as gone for good; a second call keeps the first moment. */
  void extinguish(Instant now) {
    if (extinguishedAt == null) {
      this.extinguishedAt = Objects.requireNonNull(now, "now");
    }
  }

  @Override
  public boolean equals(Object o) {
    return this == o
        || (o instanceof ExternalAccessTokenLibrary other && libraryId.equals(other.libraryId));
  }

  @Override
  public int hashCode() {
    return libraryId.hashCode();
  }
}
