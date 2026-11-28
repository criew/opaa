package io.opaa.format;

import io.opaa.sourceaccess.LoggedName;
import java.nio.file.Path;
import java.util.Locale;

/**
 * What a {@link DocumentFormat} is handed: exactly one of {@link #file()} and {@link #extractedText()}.
 * A multi-format pipeline dispatches on {@code detectedExtension} (the routed one, {@code null} if
 * unresolved or never routed), never on {@code fileName}'s suffix. With {@code attachmentIndex} set,
 * attachments are numbered as in an unfiltered run but only that one is materialized and reported
 * (empty list if none there).
 */
public record DocumentFormatSource(
    String fileName,
    Path file,
    String extractedText,
    String detectedExtension,
    Integer attachmentIndex,
    LoggedName loggedName) {

  public DocumentFormatSource {
    loggedName = loggedName == null ? LoggedName.OPEN : loggedName;
    if ((file == null) == (extractedText == null)) {
      throw new IllegalArgumentException(
          "Exactly one of file and extractedText must be set for " + fileName);
    }
    if (attachmentIndex != null && attachmentIndex < 0) {
      throw new IllegalArgumentException(
          "attachmentIndex must not be negative for " + fileName + ", got " + attachmentIndex);
    }
  }

  public DocumentFormatSource(
      String fileName,
      Path file,
      String extractedText,
      String detectedExtension,
      Integer attachmentIndex) {
    this(fileName, file, extractedText, detectedExtension, attachmentIndex, LoggedName.OPEN);
  }

  /**
   * This source, restricted to the attachment at {@code index} (see {@link #attachmentIndex()}).
   */
  public DocumentFormatSource withAttachmentIndex(int index) {
    return new DocumentFormatSource(
        fileName, file, extractedText, detectedExtension, index, loggedName);
  }

  /** This source, its names logged as {@code names} decides. */
  public DocumentFormatSource withLoggedName(LoggedName names) {
    return new DocumentFormatSource(
        fileName, file, extractedText, detectedExtension, attachmentIndex, names);
  }

  /** The name a log line gives this document: {@link #fileName()} or a reference. */
  public String logName() {
    return loggedName.of(fileName);
  }

  /**
   * The extension a pipeline handling several formats dispatches on: {@link #detectedExtension()}
   * where the registry resolved one, the file name's own lower-cased suffix only where it did not,
   * and {@code null} when there is neither. Trusting the name over the detected content would
   * reintroduce what content-based admission prevents - an XLSX misnamed {@code .csv} parsed as
   * CSV.
   */
  public String effectiveExtension() {
    if (detectedExtension != null) {
      return detectedExtension;
    }
    if (fileName == null) {
      return null;
    }
    int dot = fileName.lastIndexOf('.');
    return dot < 0 ? null : fileName.substring(dot).toLowerCase(Locale.ROOT);
  }

  /** Convenience for callers that have no detected extension to hand over (most test code). */
  public static DocumentFormatSource ofFile(Path file, String fileName) {
    return new DocumentFormatSource(fileName, file, null, null, null);
  }

  public static DocumentFormatSource ofFile(Path file, String fileName, String detectedExtension) {
    return new DocumentFormatSource(fileName, file, null, detectedExtension, null);
  }

  public static DocumentFormatSource ofExtractedText(String extractedText, String fileName) {
    return new DocumentFormatSource(fileName, null, extractedText, null, null);
  }
}
