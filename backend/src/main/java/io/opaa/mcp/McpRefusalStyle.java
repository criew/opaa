package io.opaa.mcp;

import io.opaa.common.ConditionalOnFeature;
import io.opaa.common.Feature;
import io.opaa.externalaccess.ExternalAccessSettingsService;
import io.opaa.externalaccess.security.ExternalAccessRefusalStyle;
import io.opaa.externalaccess.token.ExternalAccessTokenRejection;
import io.opaa.observability.RequestIds;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * How the MCP endpoint answers a refused call (ADR-0035): switch off with a usable token {@code
 * 503} naming the cause; switch off otherwise {@code 404}; switch on the channel's {@code 401} with
 * the reason in {@code WWW-Authenticate}.
 */
@ConditionalOnFeature(Feature.EXTERNAL_ACCESS)
@Component
class McpRefusalStyle implements ExternalAccessRefusalStyle {

  static final String CLOSED_MESSAGE =
      "Der Zugriff externer KI-Werkzeuge ist in dieser Installation zurzeit ausgeschaltet.";

  private final McpEndpoint endpoint;
  private final ExternalAccessSettingsService settings;
  private final JsonMapper jsonMapper;
  private final Clock clock;

  McpRefusalStyle(
      McpEndpoint endpoint,
      ExternalAccessSettingsService settings,
      JsonMapper jsonMapper,
      Clock clock) {
    this.endpoint = endpoint;
    this.settings = settings;
    this.jsonMapper = jsonMapper;
    this.clock = clock;
  }

  @Override
  public boolean appliesTo(HttpServletRequest request) {
    return endpoint.matches(request);
  }

  @Override
  public boolean distinguishesClosedChannel() {
    return true;
  }

  @Override
  public void refuse(HttpServletResponse response, ExternalAccessTokenRejection rejection)
      throws IOException {
    if (rejection == ExternalAccessTokenRejection.CHANNEL_CLOSED) {
      write(response, HttpStatus.SERVICE_UNAVAILABLE, CLOSED_MESSAGE, rejection);
      return;
    }
    if (!settings.isEnabled()) {
      write(response, HttpStatus.NOT_FOUND, "Nicht gefunden", null);
      return;
    }
    response.setHeader(
        HttpHeaders.WWW_AUTHENTICATE,
        "Bearer error=\"invalid_token\", error_description=\"" + rejection.marker() + "\"");
    write(response, HttpStatus.UNAUTHORIZED, "Nicht angemeldet", rejection);
  }

  /**
   * The body carries the marker as {@code reason}: on a {@code 401} it repeats {@code
   * WWW-Authenticate}, and on the {@code 503} it is the only machine-readable place for it - that
   * header belongs to an authentication challenge, which a closed channel is not.
   */
  private void write(
      HttpServletResponse response,
      HttpStatus status,
      String message,
      ExternalAccessTokenRejection rejection)
      throws IOException {
    response.setStatus(status.value());
    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("error", message);
    body.put("status", status.value());
    body.put("timestamp", Instant.now(clock).toString());
    if (rejection != null) {
      body.put("reason", rejection.marker());
    }
    String requestId = RequestIds.current();
    if (requestId != null) {
      body.put("requestId", requestId);
    }
    jsonMapper.writeValue(response.getOutputStream(), body);
  }
}
