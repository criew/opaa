package io.opaa.externalaccess.token;

import java.security.SecureRandom;
import java.util.Base64;

/**
 * Shape of a raw access token (ADR-0035, Entscheidung 2): {@code opaa_pat_} plus 256 bits of secure
 * randomness in base64url. {@link #prefixOf} is what is stored next to the hash; the prefix is
 * never logged.
 */
public final class ExternalAccessTokenValues {

  /** The fixed head of every raw value; part of the stored prefix. */
  public static final String VALUE_PREFIX = "opaa_pat_";

  /** How much of the raw value is kept for recognition, including {@link #VALUE_PREFIX}. */
  static final int STORED_PREFIX_LENGTH = VALUE_PREFIX.length() + 6;

  private static final int RANDOM_BYTES = 32;
  private static final SecureRandom RANDOM = new SecureRandom();

  private ExternalAccessTokenValues() {}

  /** A fresh raw value; it exists in memory for the length of one request and nowhere else. */
  static String generate() {
    byte[] bytes = new byte[RANDOM_BYTES];
    RANDOM.nextBytes(bytes);
    return VALUE_PREFIX + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }

  /** Whether a bearer value is shaped like an access token - the channel's own entry condition. */
  public static boolean looksLikeAccessToken(String rawValue) {
    return rawValue != null
        && rawValue.startsWith(VALUE_PREFIX)
        && rawValue.length() > VALUE_PREFIX.length();
  }

  /** The stored, displayable head of a raw value. */
  static String prefixOf(String rawValue) {
    return rawValue.length() <= STORED_PREFIX_LENGTH
        ? rawValue
        : rawValue.substring(0, STORED_PREFIX_LENGTH);
  }
}
