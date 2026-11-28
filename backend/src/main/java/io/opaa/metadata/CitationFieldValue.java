package io.opaa.metadata;

import io.opaa.api.types.DatePrecision;
import io.opaa.api.types.MetadataOrigin;

/**
 * One non-core field value of a Beleg (ADR-0024), self-describing so it renders like a core field;
 * an empty field produces none.
 *
 * @param detailOnly whether the value appears only in the Beleg detail view, not the
 *     Fundstellenzeile
 */
public record CitationFieldValue(
    String fieldKey,
    String label,
    String value,
    String displayValue,
    MetadataOrigin origin,
    DatePrecision datePrecision,
    boolean detailOnly) {

  /** An entry the Fundstellenzeile shows - every library field and most format fields. */
  public CitationFieldValue(
      String fieldKey,
      String label,
      String value,
      String displayValue,
      MetadataOrigin origin,
      DatePrecision datePrecision) {
    this(fieldKey, label, value, displayValue, origin, datePrecision, false);
  }
}
