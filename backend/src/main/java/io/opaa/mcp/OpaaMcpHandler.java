package io.opaa.mcp;

import io.modelcontextprotocol.common.McpTransportContext;
import io.modelcontextprotocol.server.McpStatelessServerHandler;
import io.modelcontextprotocol.spec.McpSchema;
import io.modelcontextprotocol.spec.McpSchema.InitializeResult;
import io.modelcontextprotocol.spec.McpSchema.JSONRPCRequest;
import io.modelcontextprotocol.spec.McpSchema.JSONRPCResponse;
import io.modelcontextprotocol.spec.McpSchema.JSONRPCResponse.JSONRPCError;
import io.modelcontextprotocol.spec.McpSchema.ListToolsResult;
import io.opaa.common.TooManyRequestsException;
import io.opaa.externalaccess.ExternalAccessSettingsService;
import io.opaa.search.SearchService;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import reactor.core.publisher.Mono;

/**
 * Per-request answers the library cannot give (ADR-0035, Umsetzungsrisiken 1 und 2): {@code
 * tools/list} from the caller's view, {@code initialize} with the installation's current
 * instructions and supported revisions, refusal of an unknown revision with {@code INVALID_PARAMS}
 * (not {@code -32022}, so dual-era clients fall back to the handshake), and silent acceptance of
 * {@code notifications/initialized}. Everything else passes through.
 */
class OpaaMcpHandler implements McpStatelessServerHandler {

  /** Where a legacy client finds the revisions this installation speaks. */
  static final String SUPPORTED_VERSIONS_KEY = "io.opaa/supportedProtocolVersions";

  /**
   * JSON-RPC leaves {@code -32000}..{@code -32099} to the server. The exhausted quota gets one of
   * them rather than {@code INTERNAL_ERROR}: it is a refusal the caller can act on by waiting.
   */
  static final int QUOTA_EXCEEDED = -32000;

  private final McpStatelessServerHandler delegate;
  private final McpToolCatalog catalog;
  private final SearchService searchService;
  private final ExternalAccessSettingsService settings;
  private final List<String> protocolVersions;

  OpaaMcpHandler(
      McpStatelessServerHandler delegate,
      McpToolCatalog catalog,
      SearchService searchService,
      ExternalAccessSettingsService settings,
      List<String> protocolVersions) {
    this.delegate = delegate;
    this.catalog = catalog;
    this.searchService = searchService;
    this.settings = settings;
    this.protocolVersions = List.copyOf(protocolVersions);
  }

  @Override
  public Mono<JSONRPCResponse> handleRequest(
      McpTransportContext transportContext, JSONRPCRequest request) {
    if (McpSchema.METHOD_TOOLS_LIST.equals(request.method())) {
      return Mono.fromCallable(
          () -> {
            try {
              return JSONRPCResponse.result(request.id(), toolsFor(transportContext));
            } catch (TooManyRequestsException e) {
              // The listing counts against the quota like every other call; an exhausted quota is
              // a named refusal here, not the 500 an escaping exception would become.
              return JSONRPCResponse.error(
                  request.id(), new JSONRPCError(QUOTA_EXCEEDED, e.getMessage()));
            }
          });
    }
    if (McpSchema.METHOD_INITIALIZE.equals(request.method())) {
      String requested = requestedVersion(request.params());
      if (requested != null && !protocolVersions.contains(requested)) {
        return Mono.just(JSONRPCResponse.error(request.id(), unsupportedVersion(requested)));
      }
      return delegate.handleRequest(transportContext, request).map(this::withInstallationState);
    }
    return delegate.handleRequest(transportContext, request);
  }

  @Override
  public Mono<Void> handleNotification(
      McpTransportContext transportContext, McpSchema.JSONRPCNotification notification) {
    if (McpSchema.METHOD_NOTIFICATION_INITIALIZED.equals(notification.method())) {
      // Every client sends it after the handshake, and a stateless server has nothing to do with it
      // - but the library's default handler finds no handler and logs a WARN per connection.
      // Accepted here, silently, which is exactly what the protocol asks for.
      return Mono.empty();
    }
    return delegate.handleNotification(transportContext, notification);
  }

  private ListToolsResult toolsFor(McpTransportContext transportContext) {
    return new ListToolsResult(
        catalog.toolsFor(
            searchService.librariesForDescription(McpRequestContext.callerOf(transportContext))),
        null,
        null);
  }

  /** The instructions of this moment, plus the revision list every client may read. */
  private JSONRPCResponse withInstallationState(JSONRPCResponse response) {
    if (!(response.result() instanceof InitializeResult result)) {
      return response;
    }
    Map<String, Object> meta = new LinkedHashMap<>();
    if (result.meta() != null) {
      meta.putAll(result.meta());
    }
    meta.put(SUPPORTED_VERSIONS_KEY, protocolVersions);
    return JSONRPCResponse.result(
        response.id(),
        new InitializeResult(
            result.protocolVersion(),
            result.capabilities(),
            result.serverInfo(),
            settings.current().values().serverInstructions(),
            meta));
  }

  private JSONRPCError unsupportedVersion(String requested) {
    return new JSONRPCError(
        McpSchema.ErrorCodes.INVALID_PARAMS,
        "Die Protokollfassung „"
            + requested
            + "“ wird von dieser Installation nicht bedient. Bedient werden: "
            + String.join(", ", protocolVersions)
            + ".",
        Map.of(SUPPORTED_VERSIONS_KEY, protocolVersions));
  }

  private static String requestedVersion(Object params) {
    if (params instanceof Map<?, ?> map && map.get("protocolVersion") != null) {
      return map.get("protocolVersion").toString();
    }
    return null;
  }
}
