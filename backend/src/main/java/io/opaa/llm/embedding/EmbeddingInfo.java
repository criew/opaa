package io.opaa.llm.embedding;

/**
 * The installed embedding model as {@code embedding_model} holds it; changes go through {@link
 * EmbeddingModelAdministration}. {@code provider} is always {@code openai}. {@code baseUrl} is
 * {@code null} when it carries credentials. {@link #NOT_INSTALLED}: no model, no address, size
 * {@code 0}.
 */
public record EmbeddingInfo(
    String provider, String model, int dimensions, String baseUrl, long generation) {

  public static final EmbeddingInfo NOT_INSTALLED = new EmbeddingInfo("openai", null, 0, null, 0);

  /** A model of the initial generation, as every model before a first change. */
  public EmbeddingInfo(String provider, String model, int dimensions, String baseUrl) {
    this(provider, model, dimensions, baseUrl, EmbeddingClients.INITIAL_GENERATION);
  }

  /** Whether an embedding model is installed. */
  public boolean installed() {
    return model != null;
  }
}
