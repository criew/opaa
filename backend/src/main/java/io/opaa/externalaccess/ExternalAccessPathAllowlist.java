package io.opaa.externalaccess;

import io.opaa.common.ConditionalOnFeature;
import io.opaa.common.Feature;
import java.util.List;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.stereotype.Component;

/**
 * What an access-token call may reach: a positive list, never an exclusion list (ADR-0035). Only
 * the three reading paths (search, the text behind a hit, the token's libraries); everything else
 * is {@code 403}. {@code GET /api/v1/libraries} and the document content download are deliberately
 * not on it. {@code /mcp} is authorised and {@link #ownedMatchers() owned}, both via the one
 * matcher of its {@link ExternalAccessOwnedPath}.
 */
@ConditionalOnFeature(Feature.EXTERNAL_ACCESS)
@Component
public class ExternalAccessPathAllowlist {

  private final List<RequestMatcher> allowed;
  private final List<RequestMatcher> owned;

  // Explicit: with more than one declared constructor Spring would look for a no-arg one.
  @Autowired
  public ExternalAccessPathAllowlist(List<ExternalAccessOwnedPath> ownedPaths) {
    this(withReadingPaths(matchersOf(ownedPaths)), matchersOf(ownedPaths));
  }

  ExternalAccessPathAllowlist(List<RequestMatcher> allowed, List<RequestMatcher> owned) {
    this.allowed = List.copyOf(allowed);
    this.owned = List.copyOf(owned);
  }

  /** The matchers the filter chain authorises; everything else is refused. */
  public List<RequestMatcher> matchers() {
    return allowed;
  }

  /**
   * The paths this channel owns outright: they are routed into its filter chain <b>even without a
   * bearer value</b>, so no other chain can serve them anonymously. Only the MCP endpoint is one -
   * the Spring AI starter registers it unauthenticated, and under {@code local,dev} the development
   * filter would otherwise authenticate an anonymous call to it as the development user.
   */
  public List<RequestMatcher> ownedMatchers() {
    return owned;
  }

  private static List<RequestMatcher> withReadingPaths(List<RequestMatcher> ownedMatchers) {
    return Stream.concat(
            Stream.of(
                post("/api/v1/search"),
                get("/api/v1/search/libraries"),
                get("/api/v1/search/hits/*")),
            ownedMatchers.stream())
        .toList();
  }

  /** Mandatory: without an owned path, {@code /mcp} would be left to the other chains. */
  private static List<RequestMatcher> matchersOf(List<ExternalAccessOwnedPath> ownedPaths) {
    if (ownedPaths.isEmpty()) {
      throw new IllegalStateException("No ExternalAccessOwnedPath is contributed");
    }
    return ownedPaths.stream().map(ExternalAccessOwnedPath::matcher).toList();
  }

  private static RequestMatcher get(String pattern) {
    return PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, pattern);
  }

  private static RequestMatcher post(String pattern) {
    return PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.POST, pattern);
  }
}
