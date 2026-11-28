package io.opaa.common;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/**
 * SHA-256 digests. Text is hashed over its UTF-8 bytes; hex is lower case. Every Java platform must
 * provide SHA-256, so its absence is an {@link IllegalStateException}, not a checked case.
 */
public final class Sha256 {

  private Sha256() {}

  /** A fresh digest for callers that feed it piecewise or through a stream. */
  public static MessageDigest newDigest() {
    try {
      return MessageDigest.getInstance("SHA-256");
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException("SHA-256 is part of every Java platform", e);
    }
  }

  /** The 32-byte digest of {@code input}. */
  public static byte[] bytes(byte[] input) {
    return newDigest().digest(input);
  }

  /** The 32-byte digest of the UTF-8 bytes of {@code text}. */
  public static byte[] bytes(String text) {
    return bytes(text.getBytes(StandardCharsets.UTF_8));
  }

  /** The digest of {@code input} as 64 lower-case hex characters. */
  public static String hex(byte[] input) {
    return HexFormat.of().formatHex(bytes(input));
  }

  /** The digest of the UTF-8 bytes of {@code text} as 64 lower-case hex characters. */
  public static String hex(String text) {
    return HexFormat.of().formatHex(bytes(text));
  }
}
