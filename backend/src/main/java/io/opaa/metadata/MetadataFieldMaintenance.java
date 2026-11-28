package io.opaa.metadata;

/**
 * The Pflege-Anker of one field in one library (ADR-0024); a library field's {@code fieldKey}
 * carries its {@code lib:} namespace. The counts are a {@link MetadataFieldFill}.
 */
public record MetadataFieldMaintenance(String fieldKey, String label, MetadataFieldFill fill) {

  public long totalDocuments() {
    return fill.totalDocuments();
  }

  public long filledDocuments() {
    return fill.filledDocuments();
  }

  public long notDeterminableDocuments() {
    return fill.notDeterminableDocuments();
  }

  /** Documents with neither a value nor a "kein Wert ermittelbar" mark. */
  public long documentsWithoutValue() {
    return fill.documentsWithoutValue();
  }

  /** {@link #documentsWithoutValue()} / {@code totalDocuments} in 0..1; 0 for an empty library. */
  public double missingShare() {
    return fill.missingShare();
  }
}
