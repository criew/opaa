package io.opaa.llm.rerank;

import io.opaa.llm.ModelEndpointUri;
import io.opaa.llm.OptionalRoleEndpoint;

/**
 * The stored rerank role (ADR-0060, Entscheidung 10), key in plain text; {@link #toString()} never
 * names key or address userinfo. {@link #enabled} is separate from the endpoint fields (ADR-0065,
 * Entscheidung 6).
 */
public record RerankEndpoint(boolean enabled, String baseUrl, String model, String apiKey)
    implements OptionalRoleEndpoint {

  /** The factory default: off and unbound. */
  public static final RerankEndpoint FACTORY_DEFAULT = new RerankEndpoint(false, "", "", "");

  public RerankEndpoint {
    baseUrl = baseUrl == null ? "" : baseUrl.strip();
    model = model == null ? "" : model.strip();
    apiKey = apiKey == null ? "" : apiKey.strip();
  }

  /** Whether both endpoint fields are present - the role is bound to a model. */
  public boolean bound() {
    return !baseUrl.isEmpty() && !model.isEmpty();
  }

  /** Endpoint and model as far as they may be logged or stored: never the key. */
  public String describeWithoutSecrets() {
    if (!bound()) {
      return "(keine Endpunktangaben)";
    }
    return model + " @ " + safeBaseUrl();
  }

  /** The base address as far as it may be shown; one carrying userinfo is replaced. */
  String safeBaseUrl() {
    return ModelEndpointUri.containsCredentials(baseUrl)
        ? "(Basis-Adresse mit Anmeldedaten - abgelehnt)"
        : baseUrl;
  }

  @Override
  public String toString() {
    return "RerankEndpoint[enabled="
        + enabled
        + ", baseUrl="
        + safeBaseUrl()
        + ", model="
        + model
        + ", apiKey=***]";
  }
}
