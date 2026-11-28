package io.opaa.indexing.source.nextcloud;

import io.opaa.common.Sha256;
import java.util.HexFormat;

/**
 * The change feature of a Nextcloud file: {@code n:} and a hash over ETag and size, so it has a
 * fixed length whatever the ETag's length. A rename keeps the ETag; the file sync notices the new
 * place itself.
 */
final class NextcloudChangeMarker {

  private NextcloudChangeMarker() {}

  static String of(String etag, long size) {
    return "n:" + HexFormat.of().formatHex(Sha256.bytes(etag + "\n" + size), 0, 20);
  }
}
