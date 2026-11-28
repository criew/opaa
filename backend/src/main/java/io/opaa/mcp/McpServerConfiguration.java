package io.opaa.mcp;

import io.modelcontextprotocol.json.jackson3.JacksonMcpJsonMapper;
import io.modelcontextprotocol.server.McpStatelessServerFeatures.SyncToolSpecification;
import io.modelcontextprotocol.spec.McpStatelessServerTransport;
import io.opaa.common.ConditionalOnFeature;
import io.opaa.common.Feature;
import io.opaa.externalaccess.ExternalAccessSettingsService;
import io.opaa.search.SearchService;
import java.util.List;
import org.springframework.ai.mcp.server.common.autoconfigure.properties.McpServerStreamableHttpProperties;
import org.springframework.ai.mcp.server.webmvc.transport.WebMvcStatelessServerTransport;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import tools.jackson.databind.json.JsonMapper;

/**
 * Wires the MCP server (ADR-0035), replacing two starter beans: the WebMVC transport, so each
 * request carries its caller into the tools, and a wrapping transport ({@link OpaaMcpTransport})
 * that decorates the request handler and announces the protocol revisions. Tools are the only
 * capability; registering another is the decision to expose it.
 */
@ConditionalOnFeature(Feature.EXTERNAL_ACCESS)
@Configuration
@EnableConfigurationProperties(McpProperties.class)
public class McpServerConfiguration {

  @Bean
  WebMvcStatelessServerTransport webMvcStatelessServerTransport(
      @Qualifier("mcpServerJsonMapper") JsonMapper jsonMapper,
      McpServerStreamableHttpProperties properties) {
    return WebMvcStatelessServerTransport.builder()
        .jsonMapper(new JacksonMcpJsonMapper(jsonMapper))
        .messageEndpoint(properties.getMcpEndpoint())
        .contextExtractor(McpRequestContext::of)
        .build();
  }

  @Bean
  @Primary
  McpStatelessServerTransport opaaMcpTransport(
      WebMvcStatelessServerTransport delegate,
      McpProperties properties,
      McpToolCatalog catalog,
      SearchService searchService,
      ExternalAccessSettingsService settings) {
    return new OpaaMcpTransport(
        delegate,
        properties.protocolVersions(),
        handler ->
            new OpaaMcpHandler(
                handler, catalog, searchService, settings, properties.protocolVersions()));
  }

  @Bean
  List<SyncToolSpecification> mcpToolSpecifications(McpTools tools) {
    return tools.specifications();
  }

  /**
   * Registered as an ordinary servlet filter, which runs after the security chain: a caller without
   * a usable token is refused before it learns which revisions this installation speaks.
   */
  @Bean
  FilterRegistrationBean<McpProtocolVersionFilter> mcpProtocolVersionFilter(
      McpEndpoint endpoint, McpProperties properties) {
    FilterRegistrationBean<McpProtocolVersionFilter> registration =
        new FilterRegistrationBean<>(
            new McpProtocolVersionFilter(endpoint, properties.protocolVersions()));
    registration.addUrlPatterns(endpoint.path());
    return registration;
  }
}
