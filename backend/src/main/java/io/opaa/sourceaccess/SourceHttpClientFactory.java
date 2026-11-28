package io.opaa.sourceaccess;

import io.opaa.compliance.DataFlowCarrier;
import io.opaa.observability.MeteredHttpClient;
import io.opaa.observability.OutboundMetrics;
import io.opaa.observability.OutboundTarget;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;

/**
 * Builds the {@link HttpClient} and {@code Authorization} header shared by every source-access
 * caller (crawling, downloads, RSS fetches, the source connection test) - one place for the client
 * configuration instead of a copy per caller.
 */
@DataFlowCarrier
public final class SourceHttpClientFactory {

  private SourceHttpClientFactory() {}

  /**
   * Builds the {@link HttpClient} of this package's callers with {@code Redirect.NEVER}, since JDK
   * redirects resend {@code Authorization} to any host; use {@link
   * RedirectFollowingFetcher#sendFollowingRedirects}. Uses the outbound proxy via the default
   * {@code ProxySelector} and always checks the certificate ({@link UntrustedCertificate}).
   * Requests count in {@code opaa.outbound.requests} by {@code kind} (ADR-0071, Entscheidung 8).
   */
  public static HttpClient buildHttpClient(String kind) {
    return MeteredHttpClient.of(
        HttpClient.newBuilder()
            .followRedirects(HttpClient.Redirect.NEVER)
            .connectTimeout(Duration.ofSeconds(30))
            .build(),
        OutboundMetrics.global(OutboundTarget.CONNECTOR, kind));
  }

  public static String buildAuthHeader(String username, String password) {
    if (username != null && password != null) {
      String credentials = username + ":" + password;
      return "Basic "
          + Base64.getEncoder().encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
    }
    return null;
  }
}
