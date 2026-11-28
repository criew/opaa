package io.opaa.searchadmin;

import io.opaa.api.types.RetrievalStageName;
import io.opaa.api.types.VerdictReason;
import java.util.UUID;

/**
 * What became of one document in a diagnosis run: never found, or displaced at a named stage. File
 * and library are {@code null} outside a foreign context's searched scope (Leitplanke (e)).
 *
 * @param displacedAtStage only for {@link Outcome#DISPLACED}: the <b>last</b> stage that dropped
 *     one of its chunks, since an earlier drop may survive in another list
 */
public record TrackedDocumentVerdict(
    UUID documentId,
    String fileName,
    UUID libraryId,
    String libraryName,
    Outcome outcome,
    RetrievalStageName displacedAtStage,
    VerdictReason displacedReason,
    int retrievedChunkCount,
    int selectedChunkCount) {

  public enum Outcome {

    /** The rights context may not read this document's library, so no search could reach it. */
    OUTSIDE_SEARCH_SCOPE,

    /**
     * The document's library is diagnosegesperrt and was therefore left out of the run. Follows
     * from the library's lock state alone and is therefore the same verdict whether or not the
     * target person may read that library - the diagnosis makes no statement about a locked area at
     * all (Leitplanke (e)).
     */
    IN_LOCKED_AREA,

    /** Inside the scope, but no search stage returned any of its chunks. */
    NOT_RETRIEVED,

    /** Found, then dropped at a named stage. */
    DISPLACED,

    /** In the Endauswahl. */
    IN_FINAL_SELECTION
  }
}
