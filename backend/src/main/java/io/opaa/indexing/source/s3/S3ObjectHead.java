package io.opaa.indexing.source.s3;

import java.time.Instant;
import java.util.Map;

/**
 * The head of one object, as {@link S3ObjectStore#headObject} reports it.
 *
 * @param eTag the entity tag without quotes; {@code null} when the store sent none
 * @param archived whether the object needs a restore before reading ({@link S3ArchiveState})
 * @param metadata user metadata ({@code x-amz-meta-*} without prefix), not evaluated yet
 */
public record S3ObjectHead(
    String contentType,
    String eTag,
    long size,
    Instant lastModified,
    String storageClass,
    boolean archived,
    Map<String, String> metadata) {

  public S3ObjectHead {
    metadata = metadata == null ? Map.of() : Map.copyOf(metadata);
  }
}
