package io.opaa.metadata;

import java.util.UUID;

/**
 * A core or library field reduced to what {@code field_key}-based code needs, so setting, deleting,
 * auditing and counting values stay one code path.
 *
 * @param libraryFieldId {@code null} for a core field
 */
public record MetadataFieldRef(String key, String label, UUID libraryFieldId) {

  public static MetadataFieldRef of(CoreMetadataField field) {
    return new MetadataFieldRef(field.key(), field.label(), null);
  }

  public static MetadataFieldRef of(LibraryMetadataField field) {
    return new MetadataFieldRef(field.documentFieldKey(), field.getLabel(), field.getId());
  }

  public boolean isLibraryField() {
    return libraryFieldId != null;
  }

  /** Whether a change to this field can move a chunk metadata key - the title never does. */
  public boolean affectsChunkKeys() {
    return isLibraryField() || !CoreMetadataField.TITLE.key().equals(key);
  }
}
