package io.opaa.format;

import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;

/**
 * One admitted extension ({@code ".pdf"}) of a {@link DocumentFormat} with its normalized media
 * types; {@link SupportedDocumentFormats} is their union. {@code canonicalMediaType} is the stored
 * {@code content_type}; {@code detectedMediaTypes} is empty exactly when {@code textTolerant}, else
 * includes it. {@code namesItsMediaTypes} is false for an alternate spelling ({@link
 * #asAlternateSpelling()}); see {@link #notNamedByDeclaredContentType()}.
 */
public record FormatAdmission(
    String extension,
    String canonicalMediaType,
    Set<String> detectedMediaTypes,
    boolean textTolerant,
    boolean namesItsMediaTypes,
    boolean namedByDeclaredContentType) {

  public FormatAdmission {
    if (extension == null || !extension.startsWith(".") || extension.length() < 2) {
      throw new IllegalArgumentException("Extension must start with a dot: " + extension);
    }
    if (!extension.equals(extension.toLowerCase(Locale.ROOT))) {
      throw new IllegalArgumentException("Extension must be lower-cased: " + extension);
    }
    requireNormalized(canonicalMediaType, extension);
    detectedMediaTypes = Set.copyOf(detectedMediaTypes);
    detectedMediaTypes.forEach(mediaType -> requireNormalized(mediaType, extension));
    if (textTolerant != detectedMediaTypes.isEmpty()) {
      throw new IllegalArgumentException(
          "A text-tolerant admission declares no detected media types, a strict one at least its"
              + " canonical type: "
              + extension);
    }
    if (!textTolerant && !detectedMediaTypes.contains(canonicalMediaType)) {
      throw new IllegalArgumentException(
          "The canonical media type is one of the detected ones, or content of that very type would"
              + " not match "
              + extension);
    }
  }

  /**
   * Rejects a media type that is not already in the form every lookup normalizes to - lower-cased,
   * without parameters or surrounding whitespace. Without this, a declaration like {@code
   * Application/X-Foo} would leave its extension admitted but unmatchable by any content, and would
   * reach a document row as its {@code content_type}.
   */
  private static void requireNormalized(String mediaType, String extension) {
    if (mediaType == null || mediaType.isBlank()) {
      throw new IllegalArgumentException("Missing media type for " + extension);
    }
    String normalized = mediaType.split(";", 2)[0].strip().toLowerCase(Locale.ROOT);
    if (!mediaType.equals(normalized)) {
      throw new IllegalArgumentException(
          "Media type of "
              + extension
              + " must be declared lower-cased and without parameters: "
              + mediaType);
    }
  }

  /**
   * A format Tika tells apart by its own byte signature: {@code canonicalMediaType} plus any
   * further detection that means the same format ({@code application/xhtml+xml} for {@code .html}).
   * A file claiming {@code extension} whose content detects as none of them is rejected outright.
   */
  public static FormatAdmission detectedAs(
      String extension, String canonicalMediaType, String... furtherDetectedMediaTypes) {
    Set<String> detected = new LinkedHashSet<>();
    detected.add(canonicalMediaType);
    Collections.addAll(detected, furtherDetectedMediaTypes);
    return new FormatAdmission(extension, canonicalMediaType, detected, false, true, true);
  }

  /**
   * A format whose content is only checked for being text at all - see {@link #textTolerant}. Its
   * {@code canonicalMediaType} still names the format ({@code text/markdown}), it is just never
   * what a detection has to report.
   */
  public static FormatAdmission textTolerant(String extension, String canonicalMediaType) {
    return new FormatAdmission(extension, canonicalMediaType, Set.of(), true, true, true);
  }

  /**
   * This admission as a second spelling ({@code .htm} beside {@code .html}): matched like the
   * first, but media types keep naming the first, so {@link
   * SupportedDocumentFormats#extensionForDetectedContent} never depends on iteration order.
   */
  public FormatAdmission asAlternateSpelling() {
    return new FormatAdmission(
        extension, canonicalMediaType, detectedMediaTypes, textTolerant, false, false);
  }

  /**
   * The same admission, but never named by a declared {@code Content-Type} header - for a format
   * whose media type is no trustworthy name for a downloaded file ({@code message/rfc822} is Tika's
   * textual heuristic, not a byte signature). Only the two sources without an extension in their
   * address consult that mapping (the Government Site Builder attachment profile, an S3 key without
   * a suffix); the format's own file always carries its extension.
   */
  public FormatAdmission notNamedByDeclaredContentType() {
    return new FormatAdmission(
        extension, canonicalMediaType, detectedMediaTypes, textTolerant, namesItsMediaTypes, false);
  }
}
