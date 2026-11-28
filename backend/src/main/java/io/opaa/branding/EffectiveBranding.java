package io.opaa.branding;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;

/**
 * The branding in effect: every text field carries the configured value or {@link
 * BrandingDefaults}, never {@code null}. {@link #image} is empty for every kind not configured. No
 * image bytes ({@link BrandingImage}).
 */
public record EffectiveBranding(
    String productName,
    String claim,
    String aiNotice,
    String primaryColor,
    Map<BrandingImageKind, ImageMetadata> images) {

  public EffectiveBranding {
    images = Map.copyOf(images);
  }

  /** What is configured for one image kind, or empty while none is. */
  public Optional<ImageMetadata> image(BrandingImageKind kind) {
    return Optional.ofNullable(images.get(kind));
  }

  /**
   * What is known about a configured image without loading its bytes.
   *
   * @param contentType the media type detected at upload, not one the uploader declared
   * @param version short, content-derived version used as a cache-busting query parameter
   */
  public record ImageMetadata(String contentType, String version, Instant updatedAt) {}
}
