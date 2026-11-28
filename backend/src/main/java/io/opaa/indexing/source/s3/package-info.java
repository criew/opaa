/**
 * Access layer of the S3 connector (ADR-0027): the port {@link
 * io.opaa.indexing.source.s3.S3ObjectStore}, listing, full sync, executor, event intake and
 * settings. Client, guard and failure translation come from {@code io.opaa.s3} (ADR-0030,
 * Entscheidung 8); byte ceiling, request meter and budget stay here.
 */
package io.opaa.indexing.source.s3;
