package io.opaa.indexing.document;

import io.opaa.common.Sha256;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.util.HexFormat;

public class ChecksumService {

  public String computeSha256(Path file) throws IOException {
    MessageDigest digest = Sha256.newDigest();
    try (InputStream is = Files.newInputStream(file);
        DigestInputStream dis = new DigestInputStream(is, digest)) {
      dis.readAllBytes();
    }
    return HexFormat.of().formatHex(digest.digest());
  }

  /**
   * Computes the SHA-256 checksum of already in-memory content - used for {@code RSS_FEED} runs,
   * whose text comes from an extracted detail page rather than a file on disk.
   */
  public String computeSha256(byte[] content) {
    return Sha256.hex(content);
  }
}
