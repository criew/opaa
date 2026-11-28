package io.opaa.common;

import io.opaa.compliance.DataImpact;
import java.util.Locale;

/**
 * The installation-wide feature flags (ADR-0044), each switched by {@code
 * opaa.features.<propertyKey>.enabled}, on unless set to {@code false}, and exposed under {@link
 * #jsonName()} in {@code features} of {@code GET /api/v1/auth/config}. A new flag needs a constant
 * here, a line in {@code application.yml} and a property in {@code FeaturesConfig}; {@code
 * FeaturesSpecificationTest} keeps the spec in step.
 */
@DataImpact
public enum Feature {
  PROMPT_LIBRARIES,
  METADATA,
  SPEECH_INPUT,
  EXTERNAL_ACCESS,
  CHAT_UPLOAD,
  QUICK_TOUR;

  static final String PREFIX = "opaa.features";

  /** The key under {@code opaa.features}: the constant in kebab case, e.g. {@code metadata}. */
  public String propertyKey() {
    return name().toLowerCase(Locale.ROOT).replace('_', '-');
  }

  /** The full property that switches this flag, e.g. {@code opaa.features.metadata.enabled}. */
  public String enabledProperty() {
    return PREFIX + "." + propertyKey() + ".enabled";
  }

  /** The property name in the API: the constant in camel case, e.g. {@code promptLibraries}. */
  public String jsonName() {
    StringBuilder out = new StringBuilder();
    for (String part : name().toLowerCase(Locale.ROOT).split("_")) {
      out.append(out.isEmpty() ? part : Character.toUpperCase(part.charAt(0)) + part.substring(1));
    }
    return out.toString();
  }
}
