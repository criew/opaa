/**
 * The shared S3 client layer (ADR-0027, Entscheidung 8 und 9; ADR-0030, Entscheidung 8): client
 * construction, per-request target check, translation into German credential-free exceptions and the
 * connection values. The SDK bypasses {@code io.opaa.sourceaccess}, so target validation, timeouts,
 * proxy and retries are enforced here; meter and budget are optional caller inputs.
 */
package io.opaa.s3;
