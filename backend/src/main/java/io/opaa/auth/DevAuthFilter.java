package io.opaa.auth;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Authenticates every request as a configured development user via a synthetic {@link Jwt}; no
 * token is parsed or verified. Downstream code sees the same principal as under {@code oidc}. The
 * user is chosen per request by {@value #DEV_USER_HEADER}, else the default; an unknown subject gets
 * 401. Every request counts as a recent sign-in for {@link RecentLoginPolicy}.
 */
public class DevAuthFilter extends OncePerRequestFilter {

  public static final String DEV_USER_HEADER = "X-OPAA-Dev-User";

  private static final Duration TOKEN_VALIDITY = Duration.ofHours(1);

  private final AuthProperties.DevAuth devAuth;
  private final Clock clock;

  public DevAuthFilter(AuthProperties.DevAuth devAuth, Clock clock) {
    this.devAuth = devAuth;
    this.clock = clock;
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
      throws ServletException, IOException {
    String requestedSubject = request.getHeader(DEV_USER_HEADER);
    String subject = requestedSubject == null ? devAuth.defaultUser() : requestedSubject;

    AuthProperties.DevUser user = devAuth.findUser(subject).orElse(null);
    if (user == null) {
      response.sendError(
          HttpServletResponse.SC_UNAUTHORIZED,
          "Unknown dev user '" + subject + "'; configure it under opaa.auth.dev.users");
      return;
    }

    SecurityContextHolder.getContext().setAuthentication(authenticationFor(user));
    filterChain.doFilter(request, response);
  }

  private JwtAuthenticationToken authenticationFor(AuthProperties.DevUser user) {
    Instant issuedAt = Instant.now(clock);
    Jwt jwt =
        new Jwt(
            "dev-" + user.subject(),
            issuedAt,
            issuedAt.plus(TOKEN_VALIDITY),
            Map.of("alg", "none"),
            Map.of(
                "sub",
                user.subject(),
                "iss",
                devAuth.issuer(),
                "email",
                user.email(),
                "name",
                user.displayName(),
                RecentLoginPolicy.AUTH_TIME_CLAIM,
                issuedAt.getEpochSecond()));
    return new JwtAuthenticationToken(jwt, List.of());
  }
}
