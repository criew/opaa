package io.opaa.mcp;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Refuses a request whose {@code MCP-Protocol-Version} header names an unserved revision with
 * {@code 400} before it reaches the server (ADR-0035, Entscheidung 6b). The body is plain text
 * without a JSON-RPC error, so a dual-era client falls back to the {@code initialize} handshake.
 */
class McpProtocolVersionFilter extends OncePerRequestFilter {

  private final McpEndpoint endpoint;
  private final List<String> protocolVersions;

  McpProtocolVersionFilter(McpEndpoint endpoint, List<String> protocolVersions) {
    this.endpoint = endpoint;
    this.protocolVersions = List.copyOf(protocolVersions);
  }

  @Override
  protected boolean shouldNotFilter(HttpServletRequest request) {
    return !endpoint.matches(request);
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
      throws ServletException, IOException {
    String requested = request.getHeader(McpRequestContext.PROTOCOL_VERSION_HEADER);
    if (requested == null || protocolVersions.contains(requested)) {
      filterChain.doFilter(request, response);
      return;
    }
    response.setStatus(HttpStatus.BAD_REQUEST.value());
    response.setContentType(MediaType.TEXT_PLAIN_VALUE);
    response.setCharacterEncoding(StandardCharsets.UTF_8.name());
    response
        .getWriter()
        .write(
            "Die Protokollfassung „"
                + requested
                + "“ wird von dieser Installation nicht bedient. Bedient werden: "
                + String.join(", ", protocolVersions)
                + ".");
  }
}
