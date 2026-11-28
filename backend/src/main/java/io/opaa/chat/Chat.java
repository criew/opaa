package io.opaa.chat;

import io.opaa.api.types.ChatStatus;
import io.opaa.metadata.MetadataFilter;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * A persistent, space-owned chat. {@link #spaceId} never changes. Visible only to {@link
 * #authorId}, not even to an admin while {@link ChatStatus#PRIVATE}. Title, title source and {@code
 * updatedAt} are written only by {@link #applyUpdate} within one short transaction or by {@link
 * ChatRepository}'s atomic {@code @Modifying} updates, never via a stale full {@code save()} merge.
 */
@Entity
@Table(name = "chats")
public class Chat {

  @Id private UUID id;

  @Column(name = "space_id", nullable = false, updatable = false)
  private UUID spaceId;

  @Column(name = "author_id", nullable = false, updatable = false)
  private UUID authorId;

  @Column(name = "organization_id", nullable = false, updatable = false)
  private UUID organizationId;

  @Column(name = "title", length = 255)
  private String title;

  /**
   * Where {@link #title} came from - see {@link TitleSource}'s Javadoc. {@code GENERATED} unless
   * the constructor or {@link #applyUpdate} set it to {@code CUSTOM} because a title was explicitly
   * supplied.
   */
  @Enumerated(EnumType.STRING)
  @Column(name = "title_source", nullable = false, length = 20)
  private TitleSource titleSource;

  @Column(name = "use_knowledge", nullable = false)
  private boolean useKnowledge;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 20)
  private ChatStatus status;

  /**
   * Sticky @-references, the search scope when {@link #useKnowledge} is {@code false}. The join
   * table's {@code organization_id} is never set here: trigger {@code
   * trg_chat_library_references_set_organization} derives it from {@code chat_id}, and composite
   * foreign keys reject a cross-organization pair; keep it out of the Java model. {@code EAGER}
   * because the read phase reads it on a detached chat.
   */
  @ElementCollection(fetch = FetchType.EAGER)
  @CollectionTable(name = "chat_library_references", joinColumns = @JoinColumn(name = "chat_id"))
  @Column(name = "library_id")
  private Set<UUID> referencedLibraryIds = new LinkedHashSet<>();

  /**
   * The chat's sticky core-field filter as {@link MetadataFilterJson} writes it; {@code null} for
   * no filter. Applied to every question of this chat next to the search scope above - the Kontext
   * der Unterhaltung the specification names as one of the two sources of a filter (ADR-0024).
   */
  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "metadata_filter", columnDefinition = "jsonb")
  private String metadataFilter;

  /**
   * The importing caller's stable name for an imported chat, unique per author and space; {@code
   * null} for every chat the author started. Set once by {@link ChatImportService}, never by a
   * rename.
   */
  @Column(name = "import_key", length = 255, updatable = false)
  private String importKey;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  protected Chat() {}

  public Chat(
      UUID spaceId,
      UUID authorId,
      UUID organizationId,
      String title,
      boolean useKnowledge,
      Set<UUID> referencedLibraryIds) {
    this.id = UUID.randomUUID();
    this.spaceId = spaceId;
    this.authorId = authorId;
    this.organizationId = organizationId;
    this.title = title;
    // A title supplied at creation - even an explicit blank string - is CUSTOM and must never be
    // overwritten by the prefix fallback or LLM-derived title generation, see TitleSource's
    // Javadoc.
    this.titleSource = title != null ? TitleSource.CUSTOM : TitleSource.GENERATED;
    this.useKnowledge = useKnowledge;
    this.status = ChatStatus.PRIVATE;
    if (referencedLibraryIds != null) {
      this.referencedLibraryIds = new LinkedHashSet<>(referencedLibraryIds);
    }
  }

  @PrePersist
  void onCreate() {
    Instant now = Instant.now();
    if (createdAt == null) {
      this.createdAt = now;
    }
    if (updatedAt == null) {
      this.updatedAt = now;
    }
  }

  /**
   * Gives a chat that is not persisted yet the instants of an imported transcript instead of the
   * moment of persisting ({@link ChatImportService} only).
   */
  void backdate(Instant createdAt, Instant updatedAt) {
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
  }

  /** Marks a chat that is not persisted yet as imported under {@code importKey}. */
  void markImported(String importKey) {
    this.importKey = importKey;
  }

  /** The key an import gave this chat, {@code null} for a chat its author started. */
  public String getImportKey() {
    return importKey;
  }

  @PreUpdate
  void onUpdate() {
    this.updatedAt = Instant.now();
  }

  /**
   * Applies a PATCH: every parameter is optional and only overwrites the current value when
   * non-null, matching {@code ChatUpdateRequest}'s "omitted field leaves it unchanged" semantics
   * (see the OpenAPI spec).
   */
  public void applyUpdate(
      String newTitle, Boolean newUseKnowledge, Set<UUID> newReferencedLibraryIds) {
    applyUpdate(newTitle, newUseKnowledge, newReferencedLibraryIds, null);
  }

  /**
   * The same PATCH with the metadata filter: {@code null} leaves it unchanged, an empty filter
   * clears it - the one field whose "omitted" and "cleared" are told apart by emptiness.
   */
  public void applyUpdate(
      String newTitle,
      Boolean newUseKnowledge,
      Set<UUID> newReferencedLibraryIds,
      MetadataFilter newMetadataFilter) {
    if (newMetadataFilter != null) {
      applyMetadataFilter(newMetadataFilter);
    }
    if (newTitle != null) {
      this.title = newTitle;
      // A user-initiated rename is CUSTOM from here on - permanent, see TitleSource's Javadoc,
      // regardless of whether this happens before or after the chat's first answer.
      this.titleSource = TitleSource.CUSTOM;
    }
    if (newUseKnowledge != null) {
      this.useKnowledge = newUseKnowledge;
    }
    if (newReferencedLibraryIds != null) {
      this.referencedLibraryIds.clear();
      this.referencedLibraryIds.addAll(newReferencedLibraryIds);
    }
  }

  public UUID getId() {
    return id;
  }

  public UUID getSpaceId() {
    return spaceId;
  }

  public UUID getAuthorId() {
    return authorId;
  }

  public UUID getOrganizationId() {
    return organizationId;
  }

  public String getTitle() {
    return title;
  }

  public TitleSource getTitleSource() {
    return titleSource;
  }

  public boolean isUseKnowledge() {
    return useKnowledge;
  }

  public ChatStatus getStatus() {
    return status;
  }

  public Set<UUID> getReferencedLibraryIds() {
    return Collections.unmodifiableSet(referencedLibraryIds);
  }

  /** Sets or clears (empty filter) the sticky metadata filter. */
  public void applyMetadataFilter(MetadataFilter filter) {
    this.metadataFilter = MetadataFilterJson.write(filter);
  }

  /** The sticky metadata filter, {@link MetadataFilter#NONE} when the chat has none. */
  public MetadataFilter getMetadataFilter() {
    return MetadataFilterJson.read(metadataFilter);
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }
}
