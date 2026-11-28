package io.opaa.chat;

import io.opaa.metadata.MetadataFilter;
import java.util.List;
import java.util.UUID;

/**
 * Domain counterpart of the generated {@code ChatUpdateRequest}: every field overwrites only when
 * non-null (PATCH, as {@link Chat#applyUpdate}); for {@code referencedLibraryIds} {@code null}
 * means omitted, an empty list means clear.
 */
public final class ChatPatch {

  private String title;
  private Boolean useKnowledge;
  private List<UUID> referencedLibraryIds;
  private MetadataFilter metadataFilter;

  public ChatPatch() {}

  /**
   * The chat's core-field filter: {@code null} means "omitted", an empty filter means "clear" - the
   * same omitted/cleared distinction {@code referencedLibraryIds} draws with an empty list.
   */
  public ChatPatch metadataFilter(MetadataFilter metadataFilter) {
    this.metadataFilter = metadataFilter;
    return this;
  }

  public MetadataFilter getMetadataFilter() {
    return metadataFilter;
  }

  public ChatPatch title(String title) {
    this.title = title;
    return this;
  }

  public ChatPatch useKnowledge(Boolean useKnowledge) {
    this.useKnowledge = useKnowledge;
    return this;
  }

  public ChatPatch referencedLibraryIds(List<UUID> referencedLibraryIds) {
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
