package io.opaa.compliance;

import java.io.IOException;

/**
 * Port through which a module ({@code @Component} with a {@code public static final CATEGORY})
 * exports one category of a person's self-disclosure. {@link #export} runs outside a transaction,
 * reads page by page in short read-only transactions, never collects all rows, writes only the
 * subject's rows and positive-list fields, names others only as {@link
 * SelfDisclosureLabels#OTHER_PERSON} or {@link SelfDisclosureLabels#SYSTEM}, never justifications.
 * Sink exceptions end the export.
 */
public interface SelfDisclosureExporter {

  /** The category this exporter delivers; the same instance as its {@code CATEGORY} constant. */
  SelfDisclosureCategory category();

  /**
   * Writes every record of {@code subject} in this category, section by section, to {@code sink}.
   */
  void export(SelfDisclosureSubject subject, SelfDisclosureSink sink) throws IOException;
}
