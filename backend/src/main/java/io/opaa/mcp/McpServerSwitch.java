package io.opaa.mcp;

import io.opaa.common.Feature;
import io.opaa.common.FeatureFlags;
import java.util.Map;
import org.springframework.boot.EnvironmentPostProcessor;
import org.springframework.boot.SpringApplication;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

/**
 * Keeps the Spring AI MCP server out of the context while external access is switched off
 * (ADR-0044); otherwise the starter would register an unguarded {@code /mcp}. The override is the
 * first property source, so no other setting can re-enable it. With the feature on it adds nothing.
 */
public class McpServerSwitch implements EnvironmentPostProcessor {

  static final String PROPERTY_SOURCE = "opaaExternalAccessSwitchedOff";
  static final String SERVER_ENABLED = "spring.ai.mcp.server.enabled";

  @Override
  public void postProcessEnvironment(
      ConfigurableEnvironment environment, SpringApplication application) {
    if (!FeatureFlags.isEnabled(environment, Feature.EXTERNAL_ACCESS)) {
      environment
          .getPropertySources()
          .addFirst(new MapPropertySource(PROPERTY_SOURCE, Map.of(SERVER_ENABLED, "false")));
    }
  }
}
