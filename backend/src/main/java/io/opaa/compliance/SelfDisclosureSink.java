package io.opaa.compliance;

import java.io.IOException;
import java.util.Map;

/**
 * Streams a {@link SelfDisclosureExporter}'s records into the archive. Sections open forward only,
 * each at most once. Records carry only positive-list keys with {@code null}, String, Number,
 * Boolean, Instant (UTC), LocalDate, UUID or List of strings; anything else raises {@link
 * IllegalStateException}.
 */
public interface SelfDisclosureSink {

  /** Opens the section {@code key} of the exporter's category; the previous one is closed. */
  RecordWriter section(String key) throws IOException;

  /** Writes the records of one open section. */
  @FunctionalInterface
  interface RecordWriter {

    /** Writes one flat record, field key to value; a field absent from the map is written empty. */
    void write(Map<String, ?> record) throws IOException;
  }
}
