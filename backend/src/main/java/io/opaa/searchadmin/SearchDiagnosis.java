package io.opaa.searchadmin;

import io.opaa.api.types.DiagnosisContextType;
import io.opaa.chat.SearchedLibraryRef;
import io.opaa.retrieval.RetrievalExplanation;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * One diagnosis run's result; {@code explanation} is the pipeline's own protocol, unchanged.
 *
 * @param executedAt dates the answer; the tool is no Zugriffshistorien-Nachweis.
 * @param lockedLibraryCount diagnosegesperrte libraries of the organization (Leitplanke (e)), never
 *     intersected with the target person's rights; 0 outside the person context.
 */
public record SearchDiagnosis(
    String question,
    DiagnosisContextType contextType,
    String permissionProfileName,
    Instant executedAt,
    List<SearchedLibraryRef> searchScope,
    List<String> searchQueries,
    RetrievalExplanation explanation,
    List<SelectedChunk> selection,
    Map<String, DocumentDescriptor> documentsByKey,
    int lockedLibraryCount,
    TrackedDocumentVerdict trackedDocument) {

  /** One chunk of the final selection, at its 1-based position. */
  public record SelectedChunk(int rank, String chunkId, String documentKey) {}
}
