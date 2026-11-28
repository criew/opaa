package io.opaa.security;

import jakarta.servlet.http.HttpServletRequest;

/**
 * The one source of the client address for the rate limiter and the network restriction of local
 * system administrators (ADR-0033, Entscheidung 9), implemented by {@link
 * TrustedProxyClientIpResolver}: {@code X-Forwarded-For} counts only behind a trusted proxy, and
 * the answer is always numeric. Never use {@code HttpServletRequest#getRemoteAddr()} instead:
 * Spring rewrites it from the client-writable leftmost {@code X-Forwarded-For} entry.
 */
@FunctionalInterface
public interface ClientIpResolver {

  /**
   * The client's numeric address (IPv4 or IPv6), or {@code null} when the request has none. Never
   * header text.
   */
  String resolve(HttpServletRequest request);
}
