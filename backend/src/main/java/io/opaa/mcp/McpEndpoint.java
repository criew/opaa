package io.opaa.mcp;

import io.opaa.common.ConditionalOnFeature;
import io.opaa.common.Feature;
import io.opaa.externalaccess.ExternalAccessOwnedPath;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.ai.mcp.server.common.autoconfigure.properties.McpServerStreamableHttpProperties;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.stereotype.Component;

/**
 * Where the MCP server listens: {@code spring.ai.mcp.server.streamable-http.mcp-endpoint}, also in
 * the stateless mode (ADR-0035, Entscheidung 1). Filter chain rule, positive list and refusal style
 * all derive the path from this bean, so they cannot diverge.
 */
@ConditionalOnFeature(Feature.EXTERNAL_ACCESS)
@Component
public class McpEndpoint implements ExternalAccessOwnedPath {

  private final String path;
  private final RequestMatcher matcher;

  McpEndpoint(McpServerStreamableHttpProperties properties) {
    String configured = properties.getMcpEndpoint();
    if (configured == null || configured.isBlank() || !configured.startsWith("/")) {
      throw new IllegalStateException(
          "spring.ai.mcp.server.streamable-http.mcp-endpoint must be an absolute path, got: "
              + configured);
    }
    this.path = configured;
    this.matcher = PathPatternRequestMatcher.withDefaults().matcher(configured);
  }

  public String path() {
    return path;
  }

  /** The one matcher for this path - for the filter chain and for {@link #matches}. */
  @Override
  public RequestMatcher matcher() {
    return matcher;
  }

  /**
   * Whether {@code request} is aimed at the MCP endpoint, decided by the same {@code
   * PathPatternParser} as the filter chain and the route, never by raw {@code getRequestURI()}
   * (matrix variables, percent escapes such as {@code /%6Dcp}).
   */
  public boolean matches(HttpServletRequest request) {
    return matcher.matches(request);
  }
}
