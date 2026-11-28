package io.opaa.installation;

import io.opaa.common.Sha256;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;

/**
 * Generation, hashing and comparison of the installation token (ADR-0060, Entscheidung 5). Only the
 * SHA-256 hash is ever stored; a generated token carries about 190 bits, a configured one at least
 * 32 characters, so a plain hash suffices. Comparison is in constant time over the hashes.
 */
final class InstallationTokens {

  static final int GENERATED_LENGTH = 32;

  private static final char[] ALPHABET =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789".toCharArray();
  private static final SecureRandom RANDOM = new SecureRandom();

  private InstallationTokens() {}

  static String generate() {
    StringBuilder token = new StringBuilder(GENERATED_LENGTH);
    for (int i = 0; i < GENERATED_LENGTH; i++) {
      token.append(ALPHABET[RANDOM.nextInt(ALPHABET.length)]);
    }
    return token.toString();
  }

  static String hash(String token) {
    return Sha256.hex(token);
  }

  /** Whether {@code presented} hashes to {@code storedHash}; false for a missing side. */
  static boolean matches(String presented, String storedHash) {
    if (presented == null || presented.isEmpty() || storedHash == null) {
      return false;
    }
    return MessageDigest.isEqual(
        hash(presented).getBytes(StandardCharsets.US_ASCII),
        storedHash.getBytes(StandardCharsets.US_ASCII));
  }
}
