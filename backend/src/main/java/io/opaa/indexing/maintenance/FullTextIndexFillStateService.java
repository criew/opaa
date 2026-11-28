package io.opaa.indexing.maintenance;

import io.opaa.indexing.chunk.FullTextChunkStore;
import io.opaa.knowledge.VectorTable;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Queryable full-text fill state (ADR-0065, Entscheidung 8), read-only counterpart of {@link
 * FullTextChunkStore}: a row counts as indexed only at {@link
 * FullTextChunkStore#CURRENT_TSV_VERSION}; search itself does not filter on it (ADR-0028).
 */
@Component
public class FullTextIndexFillStateService {

  private final JdbcTemplate jdbcTemplate;
  private final String vectorStoreTable;
  private final VectorTable vectorTable;

  /**
   * Without a vector table - before the first embedding model - there is no chunk on either side,
   * since both stores are written together; every library then has the zero state.
   */
  public FullTextIndexFillStateService(JdbcTemplate jdbcTemplate, VectorTable vectorTable) {
    this.jdbcTemplate = jdbcTemplate;
    this.vectorStoreTable = vectorTable.qualifiedName();
    this.vectorTable = vectorTable;
  }

  /**
   * The fill state of one library. All three counts come from a single query, not separate round
   * trips, so a concurrently committing indexing run cannot produce an inconsistent tuple - {@code
   * READ COMMITTED} allows exactly that across separate statements. The {@code vector_store} count
   * is filtered by {@code metadata->>'library_id'}, backed by its own expression index.
   */
  public FullTextIndexFillState fillStateForLibrary(UUID libraryId) {
    if (!vectorTable.existsIn(jdbcTemplate)) {
      return new FullTextIndexFillState(libraryId, 0, 0, 0);
    }
    String chunkStillPresent = chunkStillPresent(vectorStoreTable);
    String sql =
        "SELECT "
            + "  (SELECT count(*) FROM "
            + vectorStoreTable
            + " WHERE metadata->>'library_id' = ?) AS total, "
            + "  (SELECT count(*) FROM chunk_full_text f "
            + "     WHERE f.library_id = ? AND f.content_tsv_version = ?"
            + chunkStillPresent
            + ") AS indexed, "
            + "  (SELECT count(*) FROM chunk_full_text f "
            + "     WHERE f.library_id = ? AND f.content_tsv_version <> ?"
            + chunkStillPresent
            + ") AS outdated";
    return jdbcTemplate.queryForObject(
        sql,
        (rs, rowNum) ->
            new FullTextIndexFillState(
                libraryId, rs.getLong("total"), rs.getLong("indexed"), rs.getLong("outdated")),
        libraryId.toString(),
        libraryId,
        FullTextChunkStore.CURRENT_TSV_VERSION,
        libraryId,
        FullTextChunkStore.CURRENT_TSV_VERSION);
  }

  /**
   * Fill state of each of {@code libraryIds} with a chunk on either side ({@code FULL OUTER JOIN});
   * libraries without chunks are absent. The caller must pass only libraries it may display, since
   * the query is not scoped to an organization.
   */
  public List<FullTextIndexFillState> fillStateForLibraries(Collection<UUID> libraryIds) {
    Set<UUID> distinct = new LinkedHashSet<>(libraryIds);
    if (distinct.isEmpty() || !vectorTable.existsIn(jdbcTemplate)) {
      return List.of();
    }
    String chunkStillPresent = chunkStillPresent(vectorStoreTable);
    String idPlaceholders = placeholders(distinct.size());
    String sql =
        "SELECT COALESCE(v.library_id, f.library_id) AS library_id, "
            + "       COALESCE(v.total, 0) AS total, "
            + "       COALESCE(f.indexed, 0) AS indexed, "
            + "       COALESCE(f.outdated, 0) AS outdated "
            + "FROM ("
            + "  SELECT (metadata->>'library_id')::uuid AS library_id, count(*) AS total "
            + "  FROM "
            + vectorStoreTable
            + "  WHERE metadata->>'library_id' IN ("
            + idPlaceholders
            + ") GROUP BY 1"
            + ") v "
            + "FULL OUTER JOIN ("
            + "  SELECT f.library_id, "
            + "         count(*) FILTER (WHERE f.content_tsv_version = ?) AS indexed, "
            + "         count(*) FILTER (WHERE f.content_tsv_version <> ?) AS outdated "
            + "  FROM chunk_full_text f WHERE f.library_id IN ("
            + idPlaceholders
            + ")"
            + chunkStillPresent
            + " GROUP BY 1"
            + ") f ON v.library_id = f.library_id";

    List<Object> arguments = new ArrayList<>();
    distinct.forEach(id -> arguments.add(id.toString()));
    arguments.add(FullTextChunkStore.CURRENT_TSV_VERSION);
    arguments.add(FullTextChunkStore.CURRENT_TSV_VERSION);
    arguments.addAll(distinct);

    return jdbcTemplate.query(
        sql,
        (rs, rowNum) ->
            new FullTextIndexFillState(
                (UUID) rs.getObject("library_id"),
                rs.getLong("total"),
                rs.getLong("indexed"),
                rs.getLong("outdated")),
        arguments.toArray());
  }

  /**
   * Counts only rows whose chunk still exists, so a {@code chunk_full_text} row left by a
   * half-failed delete does not create a backlog the re-index cannot clear.
   */
  private static String chunkStillPresent(String vectorStoreTable) {
    return " AND EXISTS (SELECT 1 FROM " + vectorStoreTable + " v WHERE v.id = f.chunk_id)";
  }

  private static String placeholders(int count) {
    return String.join(", ", Collections.nCopies(count, "?"));
  }
}
