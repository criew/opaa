package io.opaa.query.filter;

import io.opaa.api.types.LibraryMetadataFieldType;
import io.opaa.format.FormatMetadataField;
import io.opaa.metadata.CoreMetadataField;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * What the filter interface needs for one person and one search scope: Füllstand per filterable
 * core field, occurring Dokumentart values and the Datum/Stand span. Built in the asking person's
 * rights context over the libraries the next question would search, never globally (ADR-0024).
 *
 * @param documentDateMin earliest Datum/Stand value, {@code null} without any; likewise the max.
 */
public record MetadataFilterOptions(
    long totalDocuments,
    List<FieldOption> fields,
    List<DocumentTypeOption> documentTypes,
    LocalDate documentDateMin,
    LocalDate documentDateMax,
    List<LibraryFieldOption> libraryFields,
    List<FormatFieldOption> formatFields) {

  public MetadataFilterOptions {
    fields = List.copyOf(fields);
    documentTypes = List.copyOf(documentTypes);
    libraryFields = libraryFields == null ? List.of() : List.copyOf(libraryFields);
    formatFields = formatFields == null ? List.of() : List.copyOf(formatFields);
  }

  /**
   * One field's Füllstand: documents with a value or the mark "kein Wert ermittelbar" over the
   * scope's indexed documents, and whether that reaches the committed threshold.
   */
  public record FieldOption(
      CoreMetadataField field, long filledDocuments, long totalDocuments, double threshold) {

    public double fillShare() {
      return totalDocuments == 0 ? 0d : (double) filledDocuments / totalDocuments;
    }

    /** A field below the threshold - or any field of an empty scope - is not offered. */
    public boolean offered() {
      return totalDocuments > 0 && fillShare() >= threshold;
    }
  }

  /** One Dokumentart that occurs in the scope, with how many documents carry it. */
  public record DocumentTypeOption(String code, String label, long documentCount) {}

  /**
   * One filterable library field of the scope with its own Füllstand and occurring values. The base
   * of {@link LibraryFieldOption#fillShare()} is the field's own library, not the whole scope; the
   * values are built in the asking person's rights context.
   */
  public record LibraryFieldOption(
      UUID libraryId,
      String libraryName,
      String fieldKey,
      String label,
      LibraryMetadataFieldType type,
      long filledDocuments,
      long totalDocuments,
      double threshold,
      List<LibraryFieldValueOption> values,
      LocalDate dateMin,
      LocalDate dateMax) {

    public LibraryFieldOption {
      values = List.copyOf(values);
    }

    public double fillShare() {
      return totalDocuments == 0 ? 0d : (double) filledDocuments / totalDocuments;
    }

    /** A field below the threshold - or any field of an empty library - is not offered. */
    public boolean offered() {
      return totalDocuments > 0 && fillShare() >= threshold;
    }
  }

  /** One value of a library field that occurs in the scope, with how many documents carry it. */
  public record LibraryFieldValueOption(String code, String label, long documentCount) {}

  /**
   * One filterable format field with the values the scope's documents carry, offered as soon as one
   * document carries a value (no fill threshold). The counts show the filterable part of the scope.
   */
  public record FormatFieldOption(
      FormatMetadataField field,
      long filledDocuments,
      long totalDocuments,
      List<LibraryFieldValueOption> values,
      boolean valuesCapped) {

    /**
     * How many values of an open-ended field the options ever carry. A postbox has as many senders
     * as it has correspondents; a complete list would be an unbounded response of personal
     * addresses, a cache entry per person and a popover nobody can read. The interface offers a
     * free input for an exact value beside the list.
     */
    public static final int MAX_OFFERED_VALUES = 20;

    public FormatFieldOption {
      values = List.copyOf(values);
    }

    /** Offered as soon as one document of the scope carries a value. */
    public boolean offered() {
      return filledDocuments > 0;
    }
  }
}
