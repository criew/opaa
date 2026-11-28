package io.opaa.retrieval;

import java.util.List;
import org.springframework.ai.document.Document;

/**
 * One ranked candidate list of the pipeline, best first. {@code label} (e.g. {@code "vector search
 * · sub-query 1"}) is technical English for the explanation protocol only; no stage may branch on
 * it, only on {@code searchPath} and {@code subQuery}. Both are {@code null}/{@code 0} for a
 * derived list (the fused list and everything after); {@code subQuery} is 1-based otherwise.
 */
public record CandidateList(
    String label, List<Document> documents, SearchPath searchPath, int subQuery) {

  public CandidateList {
    documents = List.copyOf(documents);
    if ((searchPath == null) != (subQuery == 0) || subQuery < 0) {
      throw new IllegalArgumentException(
          "a searched list names its path and a sub-query >= 1, a derived list neither: path="
              + searchPath
              + ", subQuery="
              + subQuery);
    }
  }

  /** The same list - label, path and sub-query - with other documents. */
  public CandidateList withDocuments(List<Document> otherDocuments) {
    return new CandidateList(label, otherDocuments, searchPath, subQuery);
  }

  /** A list a stage after the searches derived. */
  public CandidateList(String label, List<Document> documents) {
    this(label, documents, null, 0);
  }
}
