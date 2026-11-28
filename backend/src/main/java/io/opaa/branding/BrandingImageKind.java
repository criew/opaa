package io.opaa.branding;

/**
 * The three images an operator may store in the branding settings, all validated, stored, served
 * and audited alike. {@link #label()} is the German name for messages and audit; {@link
 * #maxSizeBytes()} the largest upload, matching the {@code chk_branding_settings_*_size}
 * constraints; {@link #maxEdgePixels()} the largest edge, read from the header before decoding
 * (decompression-bomb guard).
 */
public enum BrandingImageKind {
  LOGO("Das Logo", 512 * 1024, 2000),
  LOGIN_LOGO("Das Logo der Anmeldeseite", 512 * 1024, 2000),
  LOGIN_BACKGROUND("Das Hintergrundbild der Anmeldeseite", 2 * 1024 * 1024, 4000);

  private final String label;
  private final int maxSizeBytes;
  private final int maxEdgePixels;

  BrandingImageKind(String label, int maxSizeBytes, int maxEdgePixels) {
    this.label = label;
    this.maxSizeBytes = maxSizeBytes;
    this.maxEdgePixels = maxEdgePixels;
  }

  public String label() {
    return label;
  }

  public int maxSizeBytes() {
    return maxSizeBytes;
  }

  public int maxEdgePixels() {
    return maxEdgePixels;
  }
}
