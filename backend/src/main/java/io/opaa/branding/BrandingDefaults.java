package io.opaa.branding;

/**
 * The OPAA standard every unconfigured branding field falls back to, resolved per field. Mirrors
 * docs/design/guidelines.md: {@link #PRIMARY_COLOR} is the accent {@code blue.700} of {@code
 * frontend/src/shared/theme/tokens.ts}; change both together.
 */
public final class BrandingDefaults {

  /** Maximum accepted length of {@link EffectiveBranding#productName()}, in characters. */
  public static final int MAX_PRODUCT_NAME_LENGTH = 60;

  /** Maximum accepted length of {@link EffectiveBranding#claim()}, in characters. */
  public static final int MAX_CLAIM_LENGTH = 120;

  /** Maximum accepted length of {@link EffectiveBranding#aiNotice()}, in characters. */
  public static final int MAX_AI_NOTICE_LENGTH = 500;

  public static final String PRODUCT_NAME = "opaa";

  public static final String CLAIM = "opaa weiß, was war, und hilft bei dem, was kommt.";

  /**
   * The notice that tells users the answers come from an AI (Art. 50 KI-VO). It can be replaced but
   * never switched off: a blank value falls back to this text.
   */
  public static final String AI_NOTICE =
      "Antworten werden von einer KI erzeugt und können Fehler enthalten. "
          + "Prüfen Sie wichtige Angaben anhand der Belege.";

  public static final String PRIMARY_COLOR = "#0055A4";

  private BrandingDefaults() {}
}
