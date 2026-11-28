package io.opaa.format;

import java.nio.file.Path;
import java.util.Objects;

/**
 * An embedded object a {@link DocumentFormat} found but did not chunk itself, reported via {@link
 * DocumentFormatResult#discoveredAttachments()} (ADR-0022). {@link DocumentFormatRunner} deletes
 * {@code tempFile} once the result is returned. {@code fileName} is never blank, {@code tempFile}
 * never {@code null}; {@code detectedMediaType} is {@code null} if detection was not attempted.
 */
public record DiscoveredAttachment(String fileName, Path tempFile, String detectedMediaType) {

  public DiscoveredAttachment {
    if (fileName == null || fileName.isBlank()) {
      throw new IllegalArgumentException("fileName must not be blank");
    }
    Objects.requireNonNull(tempFile, "tempFile must not be null");
  }
}
