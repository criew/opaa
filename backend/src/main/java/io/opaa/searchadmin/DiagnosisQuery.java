package io.opaa.searchadmin;

import io.opaa.api.types.DiagnosisContextType;
import io.opaa.metadata.MetadataFilter;
import java.util.UUID;

/**
 * One diagnosis run's input; no chat or message id by construction (ADR-0065, Entscheidung 9a).
 *
 * @param permissionProfileId required for {@link DiagnosisContextType#PERMISSION_PROFILE}
 * @param targetUserId required for {@link DiagnosisContextType#USER}, as is {@code justification}
 * @param metadataFilter applied exactly as a chat query applies it; {@code null} for none.
 */
public record DiagnosisQuery(
    String question,
    DiagnosisContextType contextType,
    UUID permissionProfileId,
    UUID spaceId,
    UUID targetUserId,
    String justification,
    UUID trackedDocumentId,
    MetadataFilter metadataFilter) {

  public DiagnosisQuery {
    metadataFilter = metadataFilter == null ? MetadataFilter.NONE : metadataFilter;
  }

  /** A query without a metadata filter. */
  public DiagnosisQuery(
      String question,
      DiagnosisContextType contextType,
      UUID permissionProfileId,
      UUID targetUserId,
      String justification,
      UUID trackedDocumentId) {
    this(
        question,
        contextType,
        permissionProfileId,
        null,
        targetUserId,
        justification,
        trackedDocumentId,
        MetadataFilter.NONE);
  }
}
