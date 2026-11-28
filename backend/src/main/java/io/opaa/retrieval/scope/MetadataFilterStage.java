package io.opaa.retrieval.scope;

import io.opaa.api.types.RetrievalStageName;
import io.opaa.metadata.DocumentTypeVocabularyEntry;
import io.opaa.metadata.DocumentTypeVocabularyRepository;
import io.opaa.metadata.FormatFieldCondition;
import io.opaa.metadata.LibraryFieldCondition;
import io.opaa.metadata.MetadataFilter;
import io.opaa.retrieval.RetrievalContext;
import io.opaa.retrieval.RetrievalNote;
import io.opaa.retrieval.RetrievalStage;
import io.opaa.retrieval.RetrievalState;
import io.opaa.retrieval.StageExplanation;
import io.opaa.retrieval.StageOutcome;
import java.util.ArrayList;
import java.util.List;
import org.springframework.ai.vectorstore.filter.Filter;
import org.springframework.stereotype.Component;

/**
 * The {@link RetrievalStageName#METADATA_FILTER} stage (ADR-0024): translates the filter once and
 * hands both forms on, so both search stages apply the identical condition inside the permission
 * filter. Reads the Dokumentart vocabulary once per run for the {@code NOT IN} "no value" form.
 */
@Component
public class MetadataFilterStage implements RetrievalStage {

  private final DocumentTypeVocabularyRepository vocabularyRepository;

  public MetadataFilterStage(DocumentTypeVocabularyRepository vocabularyRepository) {
    this.vocabularyRepository = vocabularyRepository;
  }

  @Override
  public RetrievalStageName name() {
    return RetrievalStageName.METADATA_FILTER;
  }

  /** The condition of one library field for the protocol - its shape names its type. */
  private static String describe(LibraryFieldCondition condition) {
    return switch (condition.type()) {
      case SELECT -> "in [" + String.join(", ", condition.codes().stream().sorted().toList()) + "]";
      case PATTERN -> "= " + condition.value();
      case DATE ->
          "between "
              + (condition.dateFrom() == null ? "open start" : condition.dateFrom())
              + " and "
              + (condition.dateTo() == null ? "open end" : condition.dateTo());
    };
  }

  @Override
  public StageOutcome apply(RetrievalContext context, RetrievalState state) {
    MetadataFilter filter = context.metadataFilter();
    if (filter.isEmpty()) {
      return new StageOutcome(
          state,
          StageExplanation.executed(
              name(), 0, 0, List.of(), List.of(RetrievalNote.METADATA_FILTER_NONE.format())));
    }
    List<String> vocabularyCodes =
        vocabularyRepository.findAllByOrderBySortOrderAsc().stream()
            .map(DocumentTypeVocabularyEntry::getCode)
            .toList();
    Filter.Expression expression =
        MetadataFilterExpressions.vectorExpression(filter, vocabularyCodes);

    List<String> notes = new ArrayList<>();
    if (filter.filtersDocumentType()) {
      notes.add(
          RetrievalNote.METADATA_FILTER_DOCUMENT_TYPES.format(
              MetadataFilterExpressions.describeTypes(filter)));
    }
    if (filter.filtersDocumentDate()) {
      notes.add(
          RetrievalNote.METADATA_FILTER_DATE_WINDOW.format(
              filter.documentDateFrom() == null ? "open start" : filter.documentDateFrom(),
              filter.documentDateTo() == null ? "open end" : filter.documentDateTo()));
    }
    for (LibraryFieldCondition condition : filter.libraryFields()) {
      notes.add(
          RetrievalNote.METADATA_FILTER_LIBRARY_FIELD.format(
              condition.fieldKey(), condition.libraryId(), describe(condition)));
    }
    for (FormatFieldCondition condition : filter.formatFields()) {
      notes.add(
          RetrievalNote.METADATA_FILTER_FORMAT_FIELD.format(
              condition.fieldKey(),
              String.join(", ", condition.values().stream().sorted().toList())));
    }
    notes.add(RetrievalNote.METADATA_FILTER_SUBORDINATE.format());
    return new StageOutcome(
        state.withMetadataFilter(filter, expression, vocabularyCodes),
        StageExplanation.executed(name(), 0, 0, List.of(), notes));
  }
}
