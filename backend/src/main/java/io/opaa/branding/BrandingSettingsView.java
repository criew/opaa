package io.opaa.branding;

import java.time.Instant;

/**
 * The stored branding settings without image bytes, as {@link
 * BrandingSettingsRepository#findSettingsWithoutImages()} returns them; any field may be {@code
 * null} ("never configured"). {@link BrandingSettingsService} turns this into an {@link
 * EffectiveBranding}.
 */
public record BrandingSettingsView(
    String productName,
    String claim,
    String aiNotice,
    String primaryColor,
    String logoContentType,
    String logoVersion,
    Instant logoUpdatedAt,
    String loginLogoContentType,
    String loginLogoVersion,
    Instant loginLogoUpdatedAt,
    String loginBackgroundContentType,
    String loginBackgroundVersion,
    Instant loginBackgroundUpdatedAt) {

  /**
   * One image's metadata, without its bytes. {@code version} is what decides whether an image is
   * configured at all: it is derived from the content, so it exists exactly when content does.
   */
  public record StoredImage(String contentType, String version, Instant updatedAt) {

    public boolean isPresent() {
      return version != null;
    }
  }

  StoredImage image(BrandingImageKind kind) {
    return switch (kind) {
      case LOGO -> new StoredImage(logoContentType, logoVersion, logoUpdatedAt);
      case LOGIN_LOGO ->
          new StoredImage(loginLogoContentType, loginLogoVersion, loginLogoUpdatedAt);
      case LOGIN_BACKGROUND ->
          new StoredImage(
              loginBackgroundContentType, loginBackgroundVersion, loginBackgroundUpdatedAt);
    };
  }
}
