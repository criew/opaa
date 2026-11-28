package io.opaa.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import org.junit.jupiter.api.Test;

class Sha256Test {

  private static final String ABC =
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
  private static final String EMPTY =
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

  @Test
  void hexMatchesTheStandardTestVectors() {
    assertThat(Sha256.hex("abc")).isEqualTo(ABC);
    assertThat(Sha256.hex("")).isEqualTo(EMPTY);
    assertThat(Sha256.hex("abc".getBytes(StandardCharsets.US_ASCII))).isEqualTo(ABC);
  }

  @Test
  void textIsHashedOverItsUtf8Bytes() {
    assertThat(Sha256.hex("Müller"))
        .isEqualTo(Sha256.hex("Müller".getBytes(StandardCharsets.UTF_8)));
    assertThat(Sha256.bytes("Müller"))
        .isEqualTo(Sha256.bytes("Müller".getBytes(StandardCharsets.UTF_8)));
  }

  @Test
  void bytesAreTheRawDigestAndEachDigestIsFresh() {
    assertThat(Sha256.bytes("abc")).hasSize(32).isEqualTo(HexFormat.of().parseHex(ABC));
    var digest = Sha256.newDigest();
    digest.update("ab".getBytes(StandardCharsets.UTF_8));
    digest.update("c".getBytes(StandardCharsets.UTF_8));
    assertThat(HexFormat.of().formatHex(digest.digest())).isEqualTo(ABC);
    assertThat(Sha256.newDigest()).isNotSameAs(Sha256.newDigest());
  }
}
