package io.opaa.indexing.spi;

/**
 * Outcome of a {@link SourceConnector#testConnection} probe; {@code message} is German, never a raw
 * exception message, {@code documentCount} is {@code null} when unreachable.
 *
 * @param credentialsVerified {@code false} when the secret was rejected or unusable, {@code true}
 *     once accepted, {@code null} when the probe did not get that far or cannot tell
 */
public record SourceConnectionTestResult(
    boolean reachable,
    String message,
    Long documentCount,
    Boolean credentialsVerified,
    ConnectorData details) {

  public SourceConnectionTestResult(boolean reachable, String message, Long documentCount) {
    this(reachable, message, documentCount, null, null);
  }

  public SourceConnectionTestResult {
    if (!reachable && documentCount != null) {
      throw new IllegalArgumentException("documentCount must be null when reachable is false");
    }
  }
}
