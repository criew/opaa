package io.opaa.indexing.source.s3;

import io.opaa.s3.S3AccessException;

/**
 * What {@link S3ObjectStore#testAccess} found for one scope; a refused step ends the probe.
 *
 * @param readAllowed {@code null} when the scope holds no object to try reading
 * @param objectCountIsLowerBound {@code true} when the first listing page was not the last
 * @param failure the exception of the refused step, {@code null} when every step passed
 */
public record S3AccessCheck(
    boolean bucketReachable,
    boolean listAllowed,
    Boolean readAllowed,
    int objectCount,
    boolean objectCountIsLowerBound,
    S3AccessException failure) {

  public boolean passed() {
    return failure == null;
  }
}
