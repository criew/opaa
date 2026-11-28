package io.opaa.sourceaccess;

import io.opaa.common.HeaderValues;
import io.opaa.compliance.DataFlowCarrier;
import io.opaa.security.TargetAddressValidator;
import io.opaa.security.TargetAddressValidator.Scope;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.function.Predicate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Sends a GET and follows up to {@link #MAX_REDIRECTS} redirects manually; the package's only
 * redirect implementation. A protocol downgrade is never followed, origin changes follow {@link
 * RedirectPolicy}, and {@code targetAddressValidator} checks every hop first. A {@code 429} is
 * retried under {@link RateLimitHandling}. Only {@link RedirectPolicy#REJECT_OFF_ORIGIN} also
 * checks the received response's origin.
 */
@DataFlowCarrier
public final class RedirectFollowingFetcher {

  private static final Logger log = LoggerFactory.getLogger(RedirectFollowingFetcher.class);

  /**
   * Maximum number of redirects a single call follows manually - generous enough for an ordinary
   * same-origin redirect chain (a trailing-slash normalization, a login-portal bounce) while still
   * bounding how many requests a misbehaving server can force per fetch.
   */
  public static final int MAX_REDIRECTS = 5;

  /** The status a source answers with when it throttles - the one status that is waited out. */
  public static final int TOO_MANY_REQUESTS = 429;

  private RedirectFollowingFetcher() {}

  /** How a redirect that changes origin (scheme, host or port) is handled. */
  public enum RedirectPolicy {
    /**
     * Keeps following an off-origin redirect, dropping {@code Authorization} for the rest of the
     * chain the moment a hop stops matching the original origin - mirrors a browser's own
     * cross-origin redirect handling. Used for directory-listing crawls, where a redirect target is
     * still a page this system is meant to keep exploring; such a caller narrows the scope further
     * to its start URL's subtree via the {@code authorizationScope} overload.
     */
    DROP_AUTHORIZATION_OFF_ORIGIN,

    /**
     * Refuses to follow an off-origin redirect at all - {@link RedirectRejectedException} is thrown
     * before the foreign target is ever contacted. Used for detail-page fetches, JSON API calls and
     * - by default - file/attachment downloads, where the target is content a feed or directory
     * listing operator controls.
     */
    REJECT_OFF_ORIGIN,

    /**
     * {@link #DROP_AUTHORIZATION_OFF_ORIGIN} for a download an API hands out from a pre-signed
     * host: an off-origin hop is followed only to an {@code https} target, and every refused hop
     * throws {@link RedirectRejectedException}, whatever the scheme of the original URL.
     */
    DROP_AUTHORIZATION_HTTPS_ONLY_OFF_ORIGIN
  }

  /**
   * {@link #sendFollowingRedirects(HttpClient, String, Duration, Map, TargetAddressValidator,
   * RedirectPolicy, RateLimitHandling)} without rate-limit retries - a {@code 429} is returned
   * as-is, for an interactive caller that must not keep a person waiting.
   */
  public static HttpResponse<InputStream> sendFollowingRedirects(
      HttpClient httpClient,
      String url,
      Duration timeout,
      Map<String, String> headers,
      TargetAddressValidator targetAddressValidator,
      RedirectPolicy policy)
      throws IOException, InterruptedException {
    return sendFollowingRedirects(
        httpClient, url, timeout, headers, targetAddressValidator, policy, RateLimitHandling.NONE);
  }

  /**
   * Sends a GET to {@code url} and follows up to {@link #MAX_REDIRECTS} redirects, resending {@code
   * headers} on every hop subject to {@code policy} off-origin. An over-long chain or a redirect
   * without {@code Location} is returned as-is. A {@code 429} is waited out ({@link
   * RateLimitPolicy#waitFor}) and the fetch retried from {@code url} up to {@link
   * RateLimitPolicy#maxRetries()} times.
   *
   * @throws RedirectRejectedException (an {@link IOException}) under {@link
   *     RedirectPolicy#REJECT_OFF_ORIGIN} on leaving the origin or an https-to-http downgrade; under
   *     {@link RedirectPolicy#DROP_AUTHORIZATION_HTTPS_ONLY_OFF_ORIGIN} on a downgrade or leaving the
   *     origin for a non-https target
   * @throws IOException under {@link RedirectPolicy#DROP_AUTHORIZATION_OFF_ORIGIN} on an
   *     https-to-http downgrade, or whatever {@link RateLimitListener#sending()} threw
   */
  public static HttpResponse<InputStream> sendFollowingRedirects(
      HttpClient httpClient,
      String url,
      Duration timeout,
      Map<String, String> headers,
      TargetAddressValidator targetAddressValidator,
      RedirectPolicy policy,
      RateLimitHandling rateLimit)
      throws IOException, InterruptedException {
    return sendFollowingRedirects(
        httpClient, url, timeout, headers, targetAddressValidator, policy, rateLimit, ANY_TARGET);
  }

  /** The {@code authorizationScope} that keeps credentials on every trusted-origin hop. */
  public static final Predicate<URI> ANY_TARGET = target -> true;

  /**
   * {@link #sendFollowingRedirects(HttpClient, String, Duration, Map, TargetAddressValidator,
   * RedirectPolicy, RateLimitHandling)} that also drops {@code Authorization} for the rest of the
   * chain once {@code authorizationScope} rejects a target. Under {@link
   * RedirectPolicy#REJECT_OFF_ORIGIN} the scope only drops the header.
   */
  public static HttpResponse<InputStream> sendFollowingRedirects(
      HttpClient httpClient,
      String url,
      Duration timeout,
      Map<String, String> headers,
      TargetAddressValidator targetAddressValidator,
      RedirectPolicy policy,
      RateLimitHandling rateLimit,
      Predicate<URI> authorizationScope)
      throws IOException, InterruptedException {
    return retryingThrottled(
        () ->
            sendOnce(
                httpClient,
                url,
                timeout,
                headers,
                targetAddressValidator,
                policy,
                authorizationScope,
                rateLimit.listener()),
        rateLimit);
  }

  /**
   * The one way to send a request with a body to a source: {@code method} with {@code body} as
   * {@code contentType} and {@code headers} (from {@link SourceRequestPolicy#headers}), target
   * validation before every attempt, {@code rateLimit} for {@code 429}/{@code Retry-After}. A
   * redirect is returned, never followed; the caller bounds the body.
   *
   * @throws RedirectRejectedException when the answer comes from another origin than {@code url}
   */
  public static HttpResponse<InputStream> sendWithBody(
      HttpClient httpClient,
      String method,
      String url,
      HttpRequest.BodyPublisher body,
      String contentType,
      Duration timeout,
      Map<String, String> headers,
      TargetAddressValidator targetAddressValidator,
      RateLimitHandling rateLimit)
      throws IOException, InterruptedException {
    URI uri = URI.create(url);
    return retryingThrottled(
        () -> {
          rateLimit.listener().connecting(uri);
          targetAddressValidator.validate(uri, Scope.PER_CONNECTION);
          HttpRequest.Builder builder =
              HttpRequest.newBuilder().uri(uri).timeout(timeout).method(method, body);
          headers.forEach(
              (name, value) ->
                  builder.header(name, HeaderValues.requireSafe(value, "value of header " + name)));
          builder.setHeader("Content-Type", contentType);
          HttpResponse<InputStream> response =
              httpClient.send(builder.build(), HttpResponse.BodyHandlers.ofInputStream());
          if (!isRedirectOriginTrusted(uri, response.uri())) {
            closeQuietly(response.body());
            throw new RedirectRejectedException(
                RedirectRejectionReason.FOREIGN_HOST, response.uri());
          }
          return response;
        },
        rateLimit);
  }

  /** One attempt of a request. */
  @FunctionalInterface
  private interface Attempt {
    HttpResponse<InputStream> send() throws IOException, InterruptedException;
  }

  /**
   * Runs {@code attempt}, waiting out a {@code 429} and running it again under {@code rateLimit};
   * the listener is told before every attempt and before every wait.
   */
  private static HttpResponse<InputStream> retryingThrottled(
      Attempt attempt, RateLimitHandling rateLimit) throws IOException, InterruptedException {
    RateLimitPolicy rateLimitPolicy = rateLimit.policy();
    for (int tried = 0; ; tried++) {
      rateLimit.listener().sending();
      HttpResponse<InputStream> response = attempt.send();
      if (response.statusCode() != TOO_MANY_REQUESTS || tried >= rateLimitPolicy.maxRetries()) {
        return response;
      }
      Duration wait = rateLimitPolicy.waitFor(response);
      closeQuietly(response.body());
      log.info(
          "Rate limited (HTTP {}) by {} - waiting {} before retry {}/{}",
          response.statusCode(),
          sanitizedOrigin(response.uri()),
          wait,
          tried + 1,
          rateLimitPolicy.maxRetries());
      rateLimit.listener().throttled(response.statusCode(), wait);
      rateLimit.sleeper().sleep(wait);
    }
  }

  private static HttpResponse<InputStream> sendOnce(
      HttpClient httpClient,
      String url,
      Duration timeout,
      Map<String, String> headers,
      TargetAddressValidator targetAddressValidator,
      RedirectPolicy policy,
      Predicate<URI> authorizationScope,
      RateLimitListener listener)
      throws IOException, InterruptedException {
    URI originalUri = URI.create(url);
    URI currentUri = originalUri;
    Map<String, String> currentHeaders = new LinkedHashMap<>(headers);

    for (int hop = 0; ; hop++) {
      listener.connecting(currentUri);
      targetAddressValidator.validate(currentUri, Scope.PER_CONNECTION);
      HttpRequest.Builder reqBuilder =
          HttpRequest.newBuilder().uri(currentUri).timeout(timeout).GET();
      currentHeaders.forEach(
          (name, value) ->
              reqBuilder.header(name, HeaderValues.requireSafe(value, "value of header " + name)));

      HttpResponse<InputStream> response =
          httpClient.send(reqBuilder.build(), HttpResponse.BodyHandlers.ofInputStream());

      // Covers a caller-supplied HttpClient that already auto-followed the redirect itself (e.g.
      // Redirect.NORMAL) - response.uri() then already reflects the followed target, which this
      // loop's own hop-by-hop Location handling below never sees.
      if (policy == RedirectPolicy.REJECT_OFF_ORIGIN
          && !isRedirectOriginTrusted(originalUri, response.uri())) {
        closeQuietly(response.body());
        throw new RedirectRejectedException(RedirectRejectionReason.FOREIGN_HOST, response.uri());
      }

      if (!isRedirectStatus(response.statusCode()) || hop >= MAX_REDIRECTS) {
        return response;
      }
      Optional<String> location = response.headers().firstValue("Location");
      if (location.isEmpty()) {
        return response;
      }

      closeQuietly(response.body());
      URI redirectUri = currentUri.resolve(location.get());
      if (isSchemeDowngrade(currentUri, redirectUri)) {
        if (policy != RedirectPolicy.DROP_AUTHORIZATION_OFF_ORIGIN) {
          throw new RedirectRejectedException(
              RedirectRejectionReason.PROTOCOL_DOWNGRADE, redirectUri);
        }
        throw new IOException(
            "refusing to follow a redirect from https to http (protocol downgrade): "
                + redirectUri);
      }
      // A same-host http->https upgrade redirect is not a foreign origin - see
      // isRedirectOriginTrusted's Javadoc.
      if (!isRedirectOriginTrusted(currentUri, redirectUri)) {
        if (policy == RedirectPolicy.REJECT_OFF_ORIGIN) {
          throw new RedirectRejectedException(RedirectRejectionReason.FOREIGN_HOST, redirectUri);
        }
        if (policy == RedirectPolicy.DROP_AUTHORIZATION_HTTPS_ONLY_OFF_ORIGIN
            && !"https".equalsIgnoreCase(redirectUri.getScheme())) {
          throw new RedirectRejectedException(RedirectRejectionReason.INSECURE_TARGET, redirectUri);
        }
        currentHeaders.remove("Authorization");
      } else if (!authorizationScope.test(redirectUri)) {
        currentHeaders.remove("Authorization");
      }
      currentUri = redirectUri;
    }
  }

  /**
   * Whether the request that drew {@code response} - the last hop of a followed chain - carried an
   * {@code Authorization} header, which a hop off the origin or out of scope drops.
   */
  public static boolean authorizationSent(HttpResponse<?> response) {
    HttpRequest request = response.request();
    return request != null && request.headers().firstValue("Authorization").isPresent();
  }

  /**
   * Whether {@code statusCode} is one of the HTTP redirect statuses this class follows manually.
   */
  public static boolean isRedirectStatus(int statusCode) {
    return statusCode == 301
        || statusCode == 302
        || statusCode == 303
        || statusCode == 307
        || statusCode == 308;
  }

  /**
   * Whether {@code a} and {@code b} are the same origin - scheme, host and port, with an absent
   * port normalized to the scheme's default first, so {@code https://intranet} and {@code
   * https://intranet:8443} are different services. Two {@code null} hosts must not compare equal:
   * {@link URI#getHost()} is {@code null} for a valid but non-standard authority, and an {@code
   * Objects.equals} comparison would call two unrelated such URLs the same origin.
   */
  public static boolean sameOrigin(URI a, URI b) {
    if (a.getHost() == null
        || b.getHost() == null
        || a.getScheme() == null
        || b.getScheme() == null) {
      return false;
    }
    return a.getScheme().equalsIgnoreCase(b.getScheme())
        && a.getHost().equalsIgnoreCase(b.getHost())
        && normalizedPort(a) == normalizedPort(b);
  }

  /**
   * Whether following a redirect from {@code from} to {@code to} would downgrade the transport from
   * {@code https} to plain {@code http} - refused unconditionally regardless of {@link
   * RedirectPolicy}.
   */
  public static boolean isSchemeDowngrade(URI from, URI to) {
    return "https".equalsIgnoreCase(from.getScheme()) && "http".equalsIgnoreCase(to.getScheme());
  }

  /**
   * Whether a redirect from {@code from} to {@code to} may still be treated as its own origin -
   * {@link #sameOrigin}'s rule plus one exception, a same-host {@code http} to {@code https}
   * upgrade at matching ports; the opposite direction is refused by {@link #isSchemeDowngrade}
   * regardless. Kept separate from {@link #sameOrigin}, which also answers narrower origin
   * questions that have nothing to do with carrying a request's credentials across a hop.
   */
  public static boolean isRedirectOriginTrusted(URI from, URI to) {
    return sameOrigin(from, to) || isSameHostSchemeUpgrade(from, to);
  }

  /**
   * Whether {@code from}/{@code to} is a same-host http-to-https upgrade at the standard ports -
   * uses {@code normalizedPort} (already used by {@link #sameOrigin}) so that {@code
   * http://host:80/a} -> {@code https://host/a} and {@code http://host/a} -> {@code
   * https://host:443/a} both count, not only the case where neither side names a port at all.
   */
  private static boolean isSameHostSchemeUpgrade(URI from, URI to) {
    if (!"http".equalsIgnoreCase(from.getScheme()) || !"https".equalsIgnoreCase(to.getScheme())) {
      return false;
    }
    if (from.getHost() == null || to.getHost() == null) {
      return false;
    }
    if (!from.getHost().equalsIgnoreCase(to.getHost())) {
      return false;
    }
    boolean bothDefaultPorts = normalizedPort(from) == 80 && normalizedPort(to) == 443;
    boolean explicitPortsMatch = from.getPort() != -1 && from.getPort() == to.getPort();
    return bothDefaultPorts || explicitPortsMatch;
  }

  private static int normalizedPort(URI uri) {
    int port = uri.getPort();
    if (port != -1) {
      return port;
    }
    if ("https".equalsIgnoreCase(uri.getScheme())) {
      return 443;
    }
    if ("http".equalsIgnoreCase(uri.getScheme())) {
      return 80;
    }
    return -1;
  }

  /**
   * Renders {@code uri} as {@code scheme://host[:port]} only - never path, query or fragment, which
   * on a redirect target can carry a token a run-log message must not surface. Used to name a
   * rejected redirect in the German, user-facing message. Not a general-purpose redaction: a
   * caller's own log statements still log the unsanitized target via the exception message.
   */
  public static String sanitizedOrigin(URI uri) {
    String scheme = uri.getScheme() == null ? "?" : uri.getScheme();
    String host = uri.getHost() == null ? "?" : uri.getHost();
    String portSuffix = uri.getPort() == -1 ? "" : ":" + uri.getPort();
    return scheme + "://" + host + portSuffix;
  }

  /**
   * Why a redirect was rejected outright under {@link RedirectPolicy#REJECT_OFF_ORIGIN} or {@link
   * RedirectPolicy#DROP_AUTHORIZATION_HTTPS_ONLY_OFF_ORIGIN} - shared so every caller builds the
   * identically worded, sanitized run-log message {@link #redirectRejectionMessage} produces.
   */
  public enum RedirectRejectionReason {
    FOREIGN_HOST,
    PROTOCOL_DOWNGRADE,
    /** An off-origin target without {@code https}. */
    INSECURE_TARGET
  }

  /**
   * Builds the German, user-facing run-log message for a rejected redirect - {@code target}'s path,
   * query and fragment are never included (see {@link #sanitizedOrigin}), only for {@link
   * RedirectRejectionReason#FOREIGN_HOST}, where {@code target} is even shown at all.
   */
  public static String redirectRejectionMessage(RedirectRejectionReason reason, URI target) {
    return switch (reason) {
      case FOREIGN_HOST ->
          "Weiterleitung auf einen fremden Host abgelehnt (Ziel: " + sanitizedOrigin(target) + ")";
      case PROTOCOL_DOWNGRADE -> "Weiterleitung von https auf http abgelehnt (Protokoll-Downgrade)";
      case INSECURE_TARGET -> "Weiterleitung auf eine fremde Adresse ohne https abgelehnt";
    };
  }

  private static void closeQuietly(InputStream in) {
    if (in == null) {
      return;
    }
    try {
      in.close();
    } catch (IOException e) {
      log.debug("Failed to close response body while following a redirect", e);
    }
  }

  /**
   * Thrown by {@link #sendFollowingRedirects} when a redirect is refused by its {@link
   * RedirectPolicy}. {@link #userMessage()} is a German, sanitized run-log text ({@link
   * #redirectRejectionMessage}); {@link #getMessage()} is the unsanitized developer detail for the
   * log only.
   */
  public static final class RedirectRejectedException extends IOException {
    private final RedirectRejectionReason reason;
    private final URI target;

    RedirectRejectedException(RedirectRejectionReason reason, URI target) {
      super(buildLogMessage(reason, target));
      this.reason = reason;
      this.target = target;
    }

    private static String buildLogMessage(RedirectRejectionReason reason, URI target) {
      return switch (reason) {
        case FOREIGN_HOST -> "redirected to a foreign host: " + target;
        case PROTOCOL_DOWNGRADE ->
            "refusing a protocol downgrade redirect (https to http): " + target;
        case INSECURE_TARGET -> "refusing an off-origin redirect to a non-https target: " + target;
      };
    }

    public RedirectRejectionReason reason() {
      return reason;
    }

    public URI target() {
      return target;
    }

    public String userMessage() {
      return redirectRejectionMessage(reason, target);
    }
  }
}
