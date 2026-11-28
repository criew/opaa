package io.opaa.format;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * A pipeline for a file-only format, reading the file exactly once per call for chunks and {@link
 * DocumentProperties}. A failure in {@link #read} propagates from {@link #run} to {@link
 * DocumentFormatRunner}; {@link #readProperties} answers it with {@link DocumentProperties#EMPTY}.
 *
 * @param <T> everything one read yields, as plain data without open resources
 */
public abstract class FileDocumentFormat<T> implements DocumentFormat {

  private static final Logger log = LoggerFactory.getLogger(FileDocumentFormat.class);

  /**
   * Abstract here, unlike the interface's own default: a format that only ever arrives as a file is
   * reached over its admitted extensions alone, so one that declared nothing could never be routed.
   */
  @Override
  public abstract Set<FormatAdmission> admittedFormats();

  /**
   * Reads {@code source}'s file into everything {@link #chunks} and {@link #properties} need.
   *
   * @throws IOException the file could not be read as this format at all - a parse failure
   */
  protected abstract T read(DocumentFormatSource source) throws IOException;

  /**
   * The chunks of an already-read document; {@link #run} attaches {@link #properties} to them.
   * {@code source} names the document (file name, extension) - a subclass never re-reads it, since
   * everything the one {@link #read} yielded is in {@code content}.
   */
  protected abstract DocumentFormatResult chunks(DocumentFormatSource source, T content);

  /** What the format itself declares about an already-read document (ADR-0024). */
  protected abstract DocumentProperties properties(T content);

  @Override
  public final DocumentFormatResult run(DocumentFormatSource source) {
    if (source.file() == null) {
      // Never reached through the registry - routing to a file format always carries a file, since
      // its detection needs bytes. Defensive rather than a NullPointerException in a subclass.
      return DocumentFormatResult.parseFailed();
    }
    T content = readUnchecked(source);
    return chunks(source, content).withProperties(properties(content));
  }

  /**
   * What {@link #run} would attach, by default from the full {@link #read}; override where
   * properties can be read more cheaply or resiliently.
   *
   * @throws IOException the file could not be read - answered as {@link DocumentProperties#EMPTY}
   */
  protected DocumentProperties declaredProperties(DocumentFormatSource source) throws IOException {
    return properties(read(source));
  }

  @Override
  public final DocumentProperties readProperties(DocumentFormatSource source) {
    if (source.file() == null) {
      return DocumentProperties.EMPTY;
    }
    try {
      return declaredProperties(source);
    } catch (IOException | RuntimeException e) {
      log.warn(
          "Could not read properties of {} via pipeline {}",
          source.logName(),
          id(),
          source.loggedName().of(e));
      return DocumentProperties.EMPTY;
    }
  }

  private T readUnchecked(DocumentFormatSource source) {
    try {
      return read(source);
    } catch (IOException e) {
      throw new UncheckedIOException("Could not read " + source.fileName(), e);
    }
  }
}
