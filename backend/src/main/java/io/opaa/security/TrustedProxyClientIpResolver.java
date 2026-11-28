package io.opaa.security;

import io.opaa.common.NumericAddress;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletRequestWrapper;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Arrays;
import java.util.Collections;
import java.util.Enumeration;
import java.util.List;
import org.springframework.security.web.util.matcher.IpAddressMatcher;

/**
 * {@link ClientIpResolver} with trusted-proxy resolution (ADR-0033, Entscheidung 9): {@code
 * X-Forwarded-For} counts only from a configured proxy network; the client is the rightmost
 * untrusted entry, or the leftmost if all are trusted. Without trusted proxies the header is
 * ignored. A non-literal entry falls back to the connection address. Reads the request beneath
 * every wrapper, since {@code ForwardedHeaderFilter} rewrites {@code getRemoteAddr()} from the
 * client-writable leftmost entry.
 */
public class TrustedProxyClientIpResolver implements ClientIpResolver {

  public static final String X_FORWARDED_FOR = "X-Forwarded-For";

  private final List<IpAddressMatcher> trustedProxies;

  public TrustedProxyClientIpResolver(List<String> trustedProxyCidrs) {
    this.trustedProxies =
        trustedProxyCidrs.stream().map(String::trim).map(IpAddressMatcher::new).toList();
  }

  public boolean hasTrustedProxies() {
    return !trustedProxies.isEmpty();
  }

  /** Whether {@code address} is a numeric address inside one of the trusted proxy networks. */
  public boolean isTrustedProxy(String address) {
    if (!isNumericAddress(address)) {
      return false;
    }
    try {
      return trustedProxies.stream().anyMatch(matcher -> matcher.matches(address));
    } catch (IllegalArgumentException unparseable) {
      return false;
    }
  }

  @Override
  public String resolve(HttpServletRequest request) {
    String remote = remoteAddress(request);
    if (remote == null || !isTrustedProxy(remote)) {
      return remote;
    }
    String header = forwardedFor(request);
    if (header == null || header.isBlank()) {
      return remote;
    }
    List<String> hops =
        Arrays.stream(header.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    if (hops.isEmpty()) {
      return remote;
    }
    for (int i = hops.size() - 1; i >= 0; i--) {
      String hop = hops.get(i);
      if (!isNumericAddress(hop)) {
        return remote;
      }
      if (!isTrustedProxy(hop)) {
        return hop;
      }
    }
    return hops.getFirst();
  }

  /** The address of the connection itself, beneath every request wrapper. */
  public String remoteAddress(HttpServletRequest request) {
    return underlying(request).getRemoteAddr();
  }

  /**
   * The {@code X-Forwarded-For} header as it arrived, beneath every request wrapper - every field
   * line joined with commas (RFC 9110 allows the header to be split; a proxy that adds its own line
   * instead of appending must still be walked through), or {@code null} without the header.
   */
  public String forwardedFor(HttpServletRequest request) {
    Enumeration<String> lines = underlying(request).getHeaders(X_FORWARDED_FOR);
    if (lines == null || !lines.hasMoreElements()) {
      return null;
    }
    return String.join(", ", Collections.list(lines));
  }

  private static HttpServletRequest underlying(HttpServletRequest request) {
    ServletRequest current = request;
    while (current instanceof ServletRequestWrapper wrapper) {
      current = wrapper.getRequest();
    }
    return current instanceof HttpServletRequest http ? http : request;
  }

  static boolean isNumericAddress(String address) {
    return NumericAddress.isNumeric(address);
  }
}
