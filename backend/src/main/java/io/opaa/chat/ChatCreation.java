package io.opaa.chat;

import io.opaa.metadata.MetadataFilter;
import java.util.List;
import java.util.UUID;

/**
 * Domain counterpart of the generated {@code ChatCreateRequest} at the {@link
 * ChatService#createChat} boundary, which turns {@code referencedLibraryIds} into the entity's
 * {@code Set}.
 */
public final class ChatCreation {

  private String title;
  private Boolean useKnowledge;
  private List<UUID> referencedLibraryIds;
  private MetadataFilter metadataFilter;

  public ChatCreation() {}

  /** The chat's initial core-field filter; {@code null} or empty means none. */
  public ChatCreation metadataFilter(MetadataFilter metadataFilter) {
    this.metadataFilter = metadataFilter;
    return this;
  }

  public MetadataFilter getMetadataFilter() {
    return metadataFilter;
  }

  public ChatCreation title(String title) {
    this.title = title;
    return this;
  }

  public ChatCreation useKnowledge(Boolean useKnowledge) {
    this.useKnowledge = useKnowledge;
    return this;
  }

  public ChatCreation referencedLibraryIds(List<UUID> referencedLibraryIds) {
    this.referencedLibraryIds = referencedLibraryIds;
    return this;
  }

  public String getTitle() {
    return title;
  }

  public Boolean getUseKnowledge() {
    return useKnowledge;
  }

  public List<UUID> getReferencedLibraryIds() {
    return referencedLibraryIds;
  }
}
