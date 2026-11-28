package io.opaa.account.web;

import io.opaa.account.LocalAuthRateLimiter;
import io.opaa.account.LocalAuthRateLimiter.AddressScope;
import io.opaa.account.LocalSelfServiceService;
import io.opaa.api.dto.LocalConfirmRegistrationRequest;
import io.opaa.api.dto.LocalForgotPasswordRequest;
import io.opaa.api.dto.LocalRegisterRequest;
import io.opaa.api.dto.LocalSetPasswordRequest;
import jakarta.validation.Valid;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * The self-service endpoints under {@code /api/v1/auth/local} (ADR-0033, Entscheidungen 9, 11),
 * {@code oidc} profile only. An available flow spends the address budget ({@link
 * LocalAuthRateLimiter}) first; address bodies skip {@code @Valid} so field rules run behind the
 * availability gate. Switched-off flows answer like an unknown route ({@code OidcSecurityConfig},
 * or here for token holders via {@link NoResourceFoundException}).
 */
@RestController
@RequestMapping("/api/v1/auth/local")
@Profile("oidc")
public class LocalSelfServiceController {

  private static final String BASE_PATH = "api/v1/auth/local/";

  private final LocalSelfServiceService service;
  private final LocalAuthRateLimiter rateLimiter;

  public LocalSelfServiceController(
      LocalSelfServiceService service, LocalAuthRateLimiter rateLimiter) {
    this.service = service;
    this.rateLimiter = rateLimiter;
  }

  @PostMapping("/set-password")
  public ResponseEntity<Void> setPassword(@Valid @RequestBody LocalSetPasswordRequest request) {
    service.setPassword(request.getToken(), request.getNewPassword());
    return ResponseEntity.noContent().build();
  }

  @PostMapping("/forgot-password")
  public ResponseEntity<Void> forgotPassword(@RequestBody LocalForgotPasswordRequest request)
      throws NoResourceFoundException {
    if (!service.isPasswordResetAvailable()) {
      throw unknownRoute("forgot-password");
    }
    rateLimiter.requireAddressAllowance(AddressScope.FORGOT_PASSWORD, request.getEmail());
    service.requestPasswordReset(request.getEmail());
    return ResponseEntity.noContent().build();
  }

  @PostMapping("/register")
  public ResponseEntity<Void> register(@RequestBody LocalRegisterRequest request)
      throws NoResourceFoundException {
    if (!service.isSelfRegistrationAvailable()) {
      throw unknownRoute("register");
    }
    rateLimiter.requireAddressAllowance(AddressScope.REGISTER, request.getEmail());
    service.register(request.getEmail());
    return ResponseEntity.accepted().build();
  }

  @PostMapping("/confirm-registration")
  public ResponseEntity<Void> confirmRegistration(
      @Valid @RequestBody LocalConfirmRegistrationRequest request) {
    service.confirmRegistration(
        request.getToken(), request.getDisplayName(), request.getNewPassword());
    return ResponseEntity.noContent().build();
  }

  /** What Spring raises for a path nobody serves - the handler renders the standard 404 body. */
  private static NoResourceFoundException unknownRoute(String path) {
    return new NoResourceFoundException(HttpMethod.POST, BASE_PATH + path, BASE_PATH + path);
  }
}
