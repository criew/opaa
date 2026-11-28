package io.opaa.externalaccess.security;

import io.opaa.externalaccess.token.ExternalAccessTokenRejection;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;

/**
 * How one path of the external-access channel answers a refused call; without a claiming style the
 * filter answers {@code 401} with the reason in {@code WWW-Authenticate}. The MCP endpoint uses it
 * to answer a closed channel with {@code 404} without and {@code 503} with a usable token
 * (ADR-0035).
 */
public interface ExternalAccessRefusalStyle {

  /** Whether this style answers for {@code request}. */
  boolean appliesTo(HttpServletRequest request);

  /**
   * Whether the value is checked <em>before</em> the installation switch, so {@link
   * ExternalAccessTokenRejection#CHANNEL_CLOSED} means "would work if open". {@code true} makes the
   * path an oracle for existing values; only a path whose specification demands it may return
   * {@code true}.
   */
  default boolean distinguishesClosedChannel() {
    return false;
  }

  /** Writes the refusal. The response is untouched when this is called. */
  void refuse(HttpServletResponse response, ExternalAccessTokenRejection rejection)
      throws IOException;
}
