package io.opaa.indexing.source.nextcloud;

/**
 * One resource of a WebDAV {@code multistatus} answer, as far as the connector reads it; absent
 * properties are {@code null}, an absent size {@code -1}.
 *
 * @param href the address as sent, percent-encoded, for later requests
 * @param path the decoded absolute path of {@code href}, without trailing slash
 */
record DavResource(
    String href,
    String path,
    boolean collection,
    String etag,
    long size,
    String contentType,
    String fileId,
    String mountType) {

  /** The last segment of {@link #path()}, {@code ""} for the root. */
  String name() {
    int slash = path.lastIndexOf('/');
    return slash < 0 ? path : path.substring(slash + 1);
  }
}
