package io.opaa.mcp;

import io.modelcontextprotocol.server.McpStatelessServerHandler;
import io.modelcontextprotocol.spec.McpStatelessServerTransport;
import java.util.List;
import java.util.function.UnaryOperator;
import reactor.core.publisher.Mono;

/**
 * The WebMVC MCP transport with two changes (ADR-0035, Entscheidung 1 und 6): announced protocol
 * revisions come from {@link McpProperties}, and it wraps the server's request handler, the only
 * seam for per-request tool lists, instructions and revision refusal.
 */
class OpaaMcpTransport implements McpStatelessServerTransport {

  private final McpStatelessServerTransport delegate;
  private final List<String> protocolVersions;
  private final UnaryOperator<McpStatelessServerHandler> decorator;

  OpaaMcpTransport(
      McpStatelessServerTransport delegate,
      List<String> protocolVersions,
      UnaryOperator<McpStatelessServerHandler> decorator) {
    this.delegate = delegate;
    this.protocolVersions = List.copyOf(protocolVersions);
    this.decorator = decorator;
  }

  @Override
  public void setMcpHandler(McpStatelessServerHandler mcpHandler) {
    delegate.setMcpHandler(decorator.apply(mcpHandler));
  }

  @Override
  public List<String> protocolVersions() {
    return protocolVersions;
  }

  @Override
  public Mono<Void> closeGracefully() {
    return delegate.closeGracefully();
  }
}
