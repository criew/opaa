package io.opaa.branding;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * The single, system-wide branding configuration row (docs/design/guidelines.md#7). Every field is
 * nullable: {@code null} means "never configured" and {@link BrandingSettingsService} resolves it
 * to {@link BrandingDefaults} at read time. Images are stored as {@code bytea} in this row (at most
 * {@link BrandingImageKind#maxSizeBytes()}), with the content type detected at upload.
 */
@Entity
@Table(name = "branding_settings")
public class BrandingSettings {

  /**
   * Always {@code 1} - see the class Javadoc; enforced by {@code chk_branding_settings_singleton}.
   */
  public static final int SINGLETON_ID = 1;

  @Id private Integer id;

  @Column(name = "product_name", length = 60)
  private String productName;

  @Column(name = "claim", length = 120)
  private String claim;

  @Column(name = "ai_notice", length = 500)
  private String aiNotice;

  @Column(name = "primary_color", length = 7)
  private String primaryColor;

  @Column(name = "logo_content")
  private byte[] logoContent;

  @Column(name = "logo_content_type", length = 50)
  private String logoContentType;

  @Column(name = "logo_version", length = 16)
  private String logoVersion;

  @Column(name = "logo_updated_at")
  private Instant logoUpdatedAt;

  @Column(name = "login_logo_content")
  private byte[] loginLogoContent;

  @Column(name = "login_logo_content_type", length = 50)
  private String loginLogoContentType;

  @Column(name = "login_logo_version", length = 16)
  private String loginLogoVersion;

  @Column(name = "login_logo_updated_at")
  private Instant loginLogoUpdatedAt;

  @Column(name = "login_background_content")
  private byte[] loginBackgroundContent;

  @Column(name = "login_background_content_type", length = 50)
  private String loginBackgroundContentType;

  @Column(name = "login_background_version", length = 16)
  private String loginBackgroundVersion;

  @Column(name = "login_background_updated_at")
  private Instant loginBackgroundUpdatedAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  protected BrandingSettings() {}

  public Integer getId() {
    return id;
  }

  public String getProductName() {
    return productName;
  }

  public String getClaim() {
    return claim;
  }

  public String getAiNotice() {
    return aiNotice;
  }

  public String getPrimaryColor() {
    return primaryColor;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  /** The stored bytes of one image, or {@code null} while none is configured for that kind. */
  byte[] imageContent(BrandingImageKind kind) {
    return switch (kind) {
      case LOGO -> logoContent;
      case LOGIN_LOGO -> loginLogoContent;
      case LOGIN_BACKGROUND -> loginBackgroundContent;
    };
  }

  /**
   * Everything known about one image except its bytes; all fields {@code null} while none is set.
   */
  BrandingSettingsView.StoredImage imageMetadata(BrandingImageKind kind) {
    return switch (kind) {
      case LOGO ->
          new BrandingSettingsView.StoredImage(logoContentType, logoVersion, logoUpdatedAt);
      case LOGIN_LOGO ->
          new BrandingSettingsView.StoredImage(
              loginLogoContentType, loginLogoVersion, loginLogoUpdatedAt);
      case LOGIN_BACKGROUND ->
          new BrandingSettingsView.StoredImage(
              loginBackgroundContentType, loginBackgroundVersion, loginBackgroundUpdatedAt);
    };
  }

  /**
   * Replaces the four non-binary fields wholesale - a {@code null} argument means "back to the OPAA
   * default", matching {@code PUT}'s own replace-everything semantics. Deliberately one method
   * rather than four setters: there is no code path that legitimately changes one of these without
   * deciding about the other three, and four setters would invite one.
   */
  void replaceSettings(String productName, String claim, String aiNotice, String primaryColor) {
    this.productName = productName;
    this.claim = claim;
    this.aiNotice = aiNotice;
    this.primaryColor = primaryColor;
    this.updatedAt = Instant.now();
  }

  /**
   * Stores a validated image. {@code contentType} is the detected one, never the declared one.
   * Passing {@code null} for all four clears the slot, which is what {@link #clearImage} does - the
   * database's {@code chk_branding_settings_*_complete} constraints reject every partial state.
   */
  void replaceImage(
      BrandingImageKind kind,
      byte[] content,
      String contentType,
      String version,
      Instant uploadedAt) {
    switch (kind) {
      case LOGO -> {
        this.logoContent = content;
        this.logoContentType = contentType;
        this.logoVersion = version;
        this.logoUpdatedAt = uploadedAt;
      }
      case LOGIN_LOGO -> {
        this.loginLogoContent = content;
        this.loginLogoContentType = contentType;
        this.loginLogoVersion = version;
        this.loginLogoUpdatedAt = uploadedAt;
      }
      case LOGIN_BACKGROUND -> {
        this.loginBackgroundContent = content;
        this.loginBackgroundContentType = contentType;
        this.loginBackgroundVersion = version;
        this.loginBackgroundUpdatedAt = uploadedAt;
      }
    }
    this.updatedAt = Instant.now();
  }

  /** Removes one configured image; the interface falls back to what it shows without one. */
  void clearImage(BrandingImageKind kind) {
    replaceImage(kind, null, null, null, null);
  }
}
