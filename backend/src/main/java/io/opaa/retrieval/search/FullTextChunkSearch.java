package io.opaa.retrieval.search;

import io.opaa.indexing.chunk.FullTextChunkStore;
import io.opaa.indexing.chunk.FullTextIdentifiers;
import io.opaa.knowledge.VectorTable;
import io.opaa.metadata.MetadataFilter;
import io.opaa.retrieval.scope.MetadataFilterExpressions;
import io.opaa.retrieval.scope.MetadataFilterStage;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.ai.document.Document;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/**
 * The lexical half of the hybrid search: one full-text query on {@code chunk_full_text} ranked by
 * {@code ts_rank}, permission filter in the {@code WHERE} clause. Mirrors {@link
 * FullTextChunkStore#indexChunks}: OR-ed German words plus weight-{@code A} {@link FullTextIdentifiers}
 * (uppercase forms only while in at most {@code limit} chunks); tokens are sanitized for {@code
 * to_tsquery}. Older {@code content_tsv_version} rows are searched unfiltered (ADR-0028).
 */
@Component
public class FullTextChunkSearch {

  /**
   * Upper bound on word tokens taken from one question. A tsquery grows linearly in tokens and a
   * pathologically long question would otherwise put hundreds of {@code OR} branches on the GIN
   * index; real questions and sub-queries stay far below this.
   */
  static final int MAX_QUERY_TOKENS = 32;

  /**
   * Maximum word token length in characters: keeps a lexeme below PostgreSQL's 2047-byte {@code
   * to_tsquery} limit even at three UTF-8 bytes per character.
   */
  static final int MAX_QUERY_TOKEN_LENGTH = 500;

  private final JdbcTemplate jdbcTemplate;
  private final ObjectMapper objectMapper;
  private final VectorTable vectorTable;

  FullTextChunkSearch(
      JdbcTemplate jdbcTemplate, ObjectMapper objectMapper, VectorTable vectorTable) {
    this.jdbcTemplate = jdbcTemplate;
    this.objectMapper = objectMapper;
    this.vectorTable = vectorTable;
  }

  /**
   * The best {@code limit} chunks for {@code question} in {@code libraryIds}, with the metadata filter
   * ({@link MetadataFilterExpressions#sqlPredicate}) after the permission filter. Uppercase word forms
   * in more than {@code limit} scoped chunks are demoted ({@link FullTextSearchResult#demotedIdentifiers()}).
   * Returns empty without a query for no libraries, no limit or nothing matchable; never "all libraries".
   * {@code vocabularyCodes} is the run's Dokumentart snapshot for the "no value" condition.
   */
  public FullTextSearchResult search(
      String question,
      Collection<UUID> libraryIds,
      MetadataFilter metadataFilter,
      Collection<String> vocabularyCodes,
      int limit) {
    if (libraryIds.isEmpty() || limit <= 0) {
      return FullTextSearchResult.empty();
    }
    // before the first embedding model there is no vector table and therefore no chunk
    if (!vectorTable.existsIn(jdbcTemplate)) {
      return FullTextSearchResult.empty();
    }
    List<String> wordTokens = wordTokens(question);
    FullTextIdentifiers.Lexemes lexemes = FullTextIdentifiers.analyze(question);
    if (wordTokens.isEmpty() && lexemes.all().isEmpty()) {
      return FullTextSearchResult.empty();
    }

    UUID[] libraries = libraryIds.toArray(UUID[]::new);
    List<Object> metadataParameters = new ArrayList<>();
    String metadataPredicate =
        MetadataFilterExpressions.sqlPredicate(
            metadataFilter, "v.metadata", vocabularyCodes, metadataParameters);
    Set<String> demoted =
        commonWordForms(
            lexemes.wordForms().keySet(), libraries, metadataPredicate, metadataParameters, limit);
    // Same bound as the word tokens: an identifier pattern has no length limit of its own, and a
    // sub-query of the decomposition is not bound by the question's own length limit either.
    List<String> identifierLexemes =
        lexemes.all().stream()
            .filter(lexeme -> !demoted.contains(lexeme))
            .map(FullTextChunkSearch::truncated)
            .toList();
    List<String> demotedWords =
        lexemes.wordForms().entrySet().stream()
            .filter(entry -> demoted.contains(entry.getKey()))
            .map(Map.Entry::getValue)
            .toList();

    List<String> tsQueryParameters = new ArrayList<>();
    String tsQueryExpression = tsQueryExpression(wordTokens, identifierLexemes, tsQueryParameters);
    String sql =
        "WITH q AS (SELECT "
            + tsQueryExpression
            + " AS tsq) "
            + "SELECT v.id AS chunk_id, v.content AS content, v.metadata AS metadata, "
            + "       ts_rank(f.content_tsv, q.tsq) AS rank "
            + "FROM chunk_full_text f "
            + "JOIN "
            + vectorTable.qualifiedName()
            + " v ON v.id = f.chunk_id, q "
            + "WHERE f.library_id = ANY(?) "
            + "  AND f.content_tsv @@ q.tsq "
            + metadataPredicate
            // Content-derived tie-break, reproducible across indexing runs (ADR-0013): ids are
            // fresh UUIDs per run, so document_id must not precede file_name. chunk_index is cast
            // to int (text sorts "10" before "2"); the id keeps the order total. Duplicate file
            // names fall through to the id and are stable only within one database.
            + "ORDER BY rank DESC, v.metadata->>'file_name',"
            + " (v.metadata->>'chunk_index')::int, chunk_id "
            + "LIMIT ?";

    List<Document> chunks =
        jdbcTemplate.query(
            connection -> {
              var statement = connection.prepareStatement(sql);
              int index = 1;
              for (String parameter : tsQueryParameters) {
                statement.setString(index++, parameter);
              }
              statement.setArray(index++, connection.createArrayOf("uuid", libraries));
              index = bindMetadataParameters(statement, index, metadataParameters);
              statement.setInt(index, limit);
              return statement;
            },
            (rs, rowNum) ->
                Document.builder()
                    .id(rs.getString("chunk_id"))
                    .text(rs.getString("content"))
                    .metadata(readMetadata(objectMapper, rs.getString("metadata")))
                    .score((double) rs.getFloat("rank"))
                    .build());
    return new FullTextSearchResult(chunks, demotedWords);
  }

  /**
   * The word-form lexemes more than {@code limit} chunks of the scope carry, in one statement: per
   * lexeme a GIN lookup under the same permission and metadata filter as the ranked query, stopped
   * after {@code limit + 1} rows. Only the membership leaves this method, never a count.
   */
  private Set<String> commonWordForms(
      Set<String> wordFormLexemes,
      UUID[] libraries,
      String metadataPredicate,
      List<Object> metadataParameters,
      int limit) {
    if (wordFormLexemes.isEmpty()) {
      return Set.of();
    }
    String join =
        metadataPredicate.isEmpty()
            ? ""
            : "JOIN " + vectorTable.qualifiedName() + " v ON v.id = f.chunk_id ";
    String sql =
        "SELECT l.lexeme FROM unnest(?::text[]) AS l(lexeme) "
            + "WHERE (SELECT count(*) FROM (SELECT 1 FROM chunk_full_text f "
            + join
            + "WHERE f.library_id = ANY(?) "
            + "  AND f.content_tsv @@ to_tsquery('simple', l.lexeme) "
            + metadataPredicate
            + " LIMIT ?) c) > ?";
    String[] lexemes = wordFormLexemes.toArray(String[]::new);
    return new HashSet<>(
        jdbcTemplate.query(
            connection -> {
              var statement = connection.prepareStatement(sql);
              int index = 1;
              statement.setArray(index++, connection.createArrayOf("text", lexemes));
              statement.setArray(index++, connection.createArrayOf("uuid", libraries));
              index = bindMetadataParameters(statement, index, metadataParameters);
              statement.setInt(index++, limit + 1);
              statement.setInt(index, limit);
              return statement;
            },
            (rs, rowNum) -> rs.getString("lexeme")));
  }

  /**
   * Binds the values of {@link MetadataFilterExpressions#sqlPredicate} from {@code index} on and
   * returns the next free index.
   */
  private static int bindMetadataParameters(
      PreparedStatement statement, int index, List<Object> metadataParameters) throws SQLException {
    int next = index;
    for (Object parameter : metadataParameters) {
      if (parameter instanceof String[] codes) {
        statement.setArray(next++, statement.getConnection().createArrayOf("text", codes));
      } else {
        statement.setString(next++, parameter.toString());
      }
    }
    return next;
  }

  /**
   * The {@code tsquery} expression, with its bind values appended to {@code parameters} in the
   * order the expression consumes them. Built as an expression with placeholders rather than as an
   * assembled query string: the tokens are sanitized, but a query text is still user input, and
   * "sanitized, therefore safe to concatenate" is the reasoning that produces injection defects.
   */
  private String tsQueryExpression(
      List<String> wordTokens, List<String> identifierLexemes, List<String> parameters) {
    if (identifierLexemes.isEmpty()) {
      parameters.add(FullTextChunkStore.TEXT_SEARCH_CONFIGURATION);
      parameters.add(String.join(" | ", wordTokens));
      return "to_tsquery(?::regconfig, ?)";
    }
    if (wordTokens.isEmpty()) {
      parameters.add(String.join(" | ", identifierLexemes));
      return "to_tsquery('simple', ?)";
    }
    parameters.add(FullTextChunkStore.TEXT_SEARCH_CONFIGURATION);
    parameters.add(String.join(" | ", wordTokens));
    parameters.add(String.join(" | ", identifierLexemes));
    return "(to_tsquery(?::regconfig, ?) || to_tsquery('simple', ?))";
  }

  /**
   * The question's words as {@code to_tsquery}-safe tokens: lowercased, split at everything that is
   * not a letter or digit, deduplicated, each capped at {@link #MAX_QUERY_TOKEN_LENGTH} characters
   * and the list at {@link #MAX_QUERY_TOKENS} entries. Stemming and stopword removal are left to
   * the {@code german} configuration the tokens are handed to - doing either here would be a
   * second, drifting copy of the analysis chain the index was built with.
   */
  static List<String> wordTokens(String question) {
    if (question == null || question.isBlank()) {
      return List.of();
    }
    Set<String> tokens = new LinkedHashSet<>();
    StringBuilder current = new StringBuilder();
    for (char character : question.toLowerCase(Locale.GERMAN).toCharArray()) {
      if (Character.isLetterOrDigit(character)) {
        current.append(character);
      } else if (current.length() > 0) {
        tokens.add(truncated(current.toString()));
        current.setLength(0);
      }
    }
    if (current.length() > 0) {
      tokens.add(truncated(current.toString()));
    }
    List<String> result = new ArrayList<>(tokens);
    return result.size() <= MAX_QUERY_TOKENS
        ? List.copyOf(result)
        : List.copyOf(result.subList(0, MAX_QUERY_TOKENS));
  }

  /**
   * Caps one lexeme at {@link #MAX_QUERY_TOKEN_LENGTH} characters, never cutting a surrogate pair
   * in half - half a pair is not encodable as UTF-8. The bound itself holds through the character
   * count alone; the pair check is defence for callers whose tokenization does not, as {@link
   * #wordTokens} does, split at a surrogate anyway.
   */
  private static String truncated(String token) {
    if (token.length() <= MAX_QUERY_TOKEN_LENGTH) {
      return token;
    }
    int end = MAX_QUERY_TOKEN_LENGTH;
    if (Character.isHighSurrogate(token.charAt(end - 1))) {
      end--;
    }
    return token.substring(0, end);
  }

  /**
   * A chunk's {@code metadata} column as a map, shared by both search paths. Null-valued keys are
   * dropped: {@link Document} rejects them outright, and a chunk must not become unretrievable over
   * a metadata key no stage reads.
   */
  static Map<String, Object> readMetadata(ObjectMapper objectMapper, String metadataJson) {
    if (metadataJson == null || metadataJson.isBlank()) {
      return Map.of();
    }
    Map<String, Object> metadata =
        objectMapper.readValue(metadataJson, new TypeReference<Map<String, Object>>() {});
    metadata.values().removeIf(java.util.Objects::isNull);
    return metadata;
  }
}
