package io.opaa.metadata;

import io.opaa.common.ValidationException;
import io.opaa.format.FormatMetadataField;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.Set;

/**
 * One {@link MetadataFilter} condition on a format field: the values a document's identifier may
 * take, matched exactly. A field not declared filterable is a caller error (400). A document without
 * a value is never excluded (Leerwert-Regel), so the field is global, not library-scoped.
 */
public record FormatFieldCondition(FormatMetadataField field, Set<String> values) {

  public FormatFieldCondition {
    if (field == null) {
      throw new ValidationException("Ein Formatfeld-Filter braucht sein Feld");
    }
    values = values == null ? Set.of() : Set.copyOf(values);
  }

  /**
   * The API shape - a field key and its values - as a condition, rejecting an unknown key, a
   * non-filterable field and a value the field's pattern does not accept with 400.
   */
  public static FormatFieldCondition parse(String fieldKey, Collection<String> values) {
    FormatMetadataField field =
        FormatMetadataField.fromKey(fieldKey)
            .orElseThrow(
                () -> new ValidationException("Unbekanntes Feld im Metadatenfilter: " + fieldKey));
    if (!field.isFilterable()) {
      throw new ValidationException("Das Feld " + field.label() + " ist nicht filterbar");
    }
    Set<String> accepted = new LinkedHashSet<>();
    if (values != null) {
      for (String value : values) {
        if (value == null || value.isBlank()) {
          continue;
        }
        // The same normalization the stored value went through - otherwise a filter on
        // "Max.Mueller@Stadt.de" would silently match nothing at all.
        accepted.add(
            field
                .normalize(value)
                .orElseThrow(
                    () ->
                        new ValidationException(
                            "Ungültiger Wert im Filter auf "
                                + field.label()
                                + ": "
                                + value.strip())));
      }
    }
    return new FormatFieldCondition(field, accepted);
  }

  /** A condition that constrains nothing - the caller drops it rather than translating it. */
  public boolean isEmpty() {
    return values.isEmpty();
  }

  public String fieldKey() {
    return field.key();
  }

  public String chunkKey() {
    return field.chunkKey();
  }

  public String presenceChunkKey() {
    return field.presenceChunkKey();
  }

  /** Whether a document carrying {@code storedValue} qualifies - no value never disqualifies. */
  public boolean matches(String storedValue) {
    return storedValue == null || values.contains(storedValue);
  }
}
