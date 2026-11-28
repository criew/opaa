package io.opaa.indexing.maintenance;

import io.opaa.metadata.CoreMetadataExtractor;
import io.opaa.metadata.CoreMetadataField;
import io.opaa.metadata.MetadataFieldFill;
import java.util.EnumMap;
import java.util.Map;
import java.util.UUID;

/**
 * Core-metadata extraction state of one library over its {@code INDEXED} documents (ADR-0024),
 * including the Füllgrad per core field as {@link MetadataFieldFill}s.
 *
 * @param pendingDocuments every document below the current version, awaiting ones included
 * @param awaitingConnectorRunDocuments pending remote documents only their next connector run advances
 * @param lastSkippedDocuments skipped by the most recent backfill call on any instance; 0 before
 */
public record MetadataBackfillProgress(
    UUID libraryId,
    long totalDocuments,
    long currentDocuments,
    long pendingDocuments,
    long awaitingConnectorRunDocuments,
    long lastSkippedDocuments,
    Map<CoreMetadataField, MetadataFieldFill> fillByField) {

  public MetadataBackfillProgress {
    Map<CoreMetadataField, MetadataFieldFill> complete = new EnumMap<>(CoreMetadataField.class);
    for (CoreMetadataField field : CoreMetadataField.values()) {
      complete.put(
          field,
          fillByField == null
              ? MetadataFieldFill.EMPTY.withTotal(totalDocuments)
              : fillByField.getOrDefault(field, MetadataFieldFill.EMPTY).withTotal(totalDocuments));
    }
    fillByField = Map.copyOf(complete);
  }

  public static MetadataBackfillProgress empty(UUID libraryId) {
    return new MetadataBackfillProgress(libraryId, 0, 0, 0, 0, 0, Map.of());
  }

  public boolean isComplete() {
    return pendingDocuments == 0;
  }

  public MetadataFieldFill fillOf(CoreMetadataField field) {
    return fillByField.get(field);
  }

  /** {@code filled / total} in 0..1; 0 for a library without indexed documents. */
  public double filledShare(CoreMetadataField field) {
    return fillOf(field).filledShare();
  }

  public long filledDocuments(CoreMetadataField field) {
    return fillOf(field).filledDocuments();
  }

  public long notDeterminableDocuments(CoreMetadataField field) {
    return fillOf(field).notDeterminableDocuments();
  }

  /** The Pflege-Anker of this library and field, counted in the administrative context. */
  public long documentsWithoutValue(CoreMetadataField field) {
    return fillOf(field).documentsWithoutValue();
  }

  /** {@code documentsWithoutValue / total} in 0..1; 0 for a library without indexed documents. */
  public double missingShare(CoreMetadataField field) {
    return fillOf(field).missingShare();
  }
}
