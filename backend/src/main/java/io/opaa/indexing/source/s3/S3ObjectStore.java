package io.opaa.indexing.source.s3;

import io.opaa.s3.S3AccessException;
import io.opaa.sourceaccess.SourceRequestMeter;

/**
 * Port of every S3 run, connection test and bucket listing (ADR-0027, Entscheidung 9), created by
 * {@link S3ClientFactory}; holds a connection pool and must be closed. Contract ({@code
 * AwsSdkS3ObjectStoreTest}): listings never return bodies; throttling is retried and counted;
 * failures are credential-free German {@link S3AccessException}s; every target is validated; a
 * run's store refuses a call beyond its budget before sending.
 */
public interface S3ObjectStore extends AutoCloseable {

  /**
   * One page of {@code scope}'s objects in key order, starting from {@code continuationToken}
   * ({@code null} for the first page). The token is valid only within this store's own listing.
   *
   * @throws S3AccessException.ListForbidden when the credentials may not list the bucket
   * @throws S3AccessException.BucketNotFound when the bucket does not exist at this endpoint
   */
  S3ListPage listObjects(S3Scope scope, String continuationToken)
      throws S3AccessException, InterruptedException;

  /**
   * The head of one object - content type, tag, size, timestamp, storage class, archive state.
   *
   * @throws S3AccessException.ObjectNotFound when there is no current object under {@code key}: a
   *     {@code 404} that a listing of the key confirms (a bare {@code 404} may come from a proxy)
   * @throws S3AccessException.ReadForbidden when the credentials may not read it
   */
  S3ObjectHead headObject(String bucket, String key) throws S3AccessException, InterruptedException;

  /**
   * Downloads one object into a temporary file <b>the caller must delete</b>, capped at {@code
   * maxBytes} while streaming; a partial file never survives.
   *
   * @throws S3AccessException.ObjectTooLarge when the object exceeds {@code maxBytes}
   * @throws S3AccessException.Archived when the object lies in an archive class without a restore
   */
  S3Download getObject(String bucket, String key, long maxBytes)
      throws S3AccessException, InterruptedException;

  /** {@link #getObject(String, String, long)} capped at the configured object size bound. */
  S3Download getObject(String bucket, String key) throws S3AccessException, InterruptedException;

  /**
   * The buckets the credentials may see, or {@link S3BucketListing.NotPermitted} when the account
   * lacks {@code s3:ListAllMyBuckets} - restricted keys are the normal case, never an error.
   */
  S3BucketListing listBuckets() throws S3AccessException, InterruptedException;

  /**
   * One listing request for at most one key of {@code bucket}: whether the credentials may list it
   * at all, answered by the same exceptions as {@link #listObjects}.
   */
  void probeListing(String bucket) throws S3AccessException, InterruptedException;

  /**
   * Probes one scope step by step - bucket reachable, listing allowed, reading allowed - and
   * reports how far it got; a refused step is the result, not an exception.
   */
  S3AccessCheck testAccess(S3Scope scope) throws S3AccessException, InterruptedException;

  /** What this store did so far: requests, throttles, bytes. */
  SourceRequestMeter meter();

  @Override
  void close();
}
