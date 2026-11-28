package io.opaa.branding.web;

import io.opaa.api.dto.BrandingResponse;
import io.opaa.branding.BrandingImage;
import io.opaa.branding.BrandingImageKind;
import io.opaa.branding.BrandingSettingsService;
import io.opaa.common.NotFoundException;
import java.time.Duration;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The read side of operator branding, reachable without authentication (both security chains list
 * these paths as {@code permitAll}) because the sign-in page needs it. It exposes only name, claim,
 * accent colour and images, no other data; writes require {@code SYSTEM_ADMIN} ({@link
 * SystemBrandingController}). {@code BrandingPublicAccessTest} proves both.
 */
@RestController
@RequestMapping("/api/v1/branding")
public class BrandingController {

  private final BrandingSettingsService brandingSettingsService;

  public BrandingController(BrandingSettingsService brandingSettingsService) {
    this.brandingSettingsService = brandingSettingsService;
  }

  @GetMapping
  public BrandingResponse getBranding() {
    return BrandingResponseMapper.toResponse(brandingSettingsService.currentBranding());
  }

  /**
   * Serves the logo's bytes under the content type detected at upload, with {@code
   * X-Content-Type-Options: nosniff}, {@code Content-Disposition: inline} with a fixed file name,
   * and {@code Content-Security-Policy: default-src 'none'; sandbox}. These are the second line of
   * defense after {@link io.opaa.branding.BrandingImageValidator}.
   */
  @GetMapping("/logo")
  public ResponseEntity<byte[]> getBrandingLogo() {
    return serve(BrandingImageKind.LOGO, "logo");
  }

  /** The sign-in page's own logo, served exactly like {@link #getBrandingLogo}. */
  @GetMapping("/login-logo")
  public ResponseEntity<byte[]> getBrandingLoginLogo() {
    return serve(BrandingImageKind.LOGIN_LOGO, "login-logo");
  }

  /** The sign-in page's background image, served exactly like {@link #getBrandingLogo}. */
  @GetMapping("/login-background")
  public ResponseEntity<byte[]> getBrandingLoginBackground() {
    return serve(BrandingImageKind.LOGIN_BACKGROUND, "login-background");
  }

  private ResponseEntity<byte[]> serve(BrandingImageKind kind, String fileName) {
    BrandingImage image =
        brandingSettingsService
            .currentImage(kind)
            .orElseThrow(() -> new NotFoundException(kind.label() + " ist nicht konfiguriert"));

    return ResponseEntity.ok()
        .contentType(MediaType.parseMediaType(image.contentType()))
        .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + fileName + "\"")
        .header("X-Content-Type-Options", "nosniff")
        .header("Content-Security-Policy", "default-src 'none'; sandbox")
        // The URL carries the content-derived version (see BrandingResponseMapper), so a changed
        // image is a different URL and this cache entry can never go stale. The ETag covers the
        // case of a client that ignores the version parameter and re-requests the bare path.
        .cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePrivate())
        .eTag(image.version())
        .body(image.content());
  }
}
