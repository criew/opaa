package io.opaa.indexing.source.s3;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * The connection test's finding for one scope (ADR-0027); {@code message} is the German diagnosis
 * of the refused step, {@code null} when every step passed.
 *
 * @param readAllowed {@code null} when the scope holds no object to try reading
 * @param objectCountIsLowerBound {@code true} when the first page was not the last one
 */
public record S3ScopeCheck(
    String bucket,
    String prefix,
    boolean bucketReachable,
    boolean listAllowed,
    Boolean readAllowed,
    long objectCount,
    boolean objectCountIsLowerBound,
    String message) {

  /** Whether every step this scope allowed to probe passed. */
  public boolean passed() {
    return message == null;
  }

  /** The finding as one entry of the test's {@code scopes} details, under the API's names. */
  public Map<String, Object> toJson() {
    Map<String, Object> json = new LinkedHashMap<>();
    json.put("bucket", bucket);
    json.put("prefix", prefix);
    json.put("bucketReachable", bucketReachable);
    json.put("listAllowed", listAllowed);
    json.put("readAllowed", readAllowed);
    json.put("objectCount", objectCount);
    json.put("objectCountIsLowerBound", objectCountIsLowerBound);
    json.put("message", message);
    return json;
  }
}
