package io.opaa.auth;

import io.opaa.common.UnauthorizedException;
import jakarta.servlet.http.HttpServletRequest;
import java.util.UUID;
import org.springframework.core.MethodParameter;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

/**
 * Resolves an {@code @}{@link Caller}-annotated {@link CurrentUser} parameter from the request
 * attribute {@link UserProvisioningFilter} sets. {@code supportsParameter} requires the annotation,
 * not just the type, so a missing resolver fails the request instead of letting {@code
 * ModelAttributeMethodProcessor} bind it from request parameters (see {@link CurrentUser}).
 */
public class CurrentUserArgumentResolver implements HandlerMethodArgumentResolver {

  static final String REQUEST_ATTRIBUTE = CurrentUserArgumentResolver.class.getName() + ".value";

  /**
   * The caller the filter chain attached to {@code request}, or {@code null} when it carries none.
   * The one way to read this attribute from outside this package, for code that is not a controller
   * method: the MCP endpoint is a {@code RouterFunction} and has no {@code @Caller} parameter to
   * resolve.
   */
  public static CurrentUser callerOf(HttpServletRequest request) {
    Object attribute = request == null ? null : request.getAttribute(REQUEST_ATTRIBUTE);
    return attribute instanceof CurrentUser currentUser ? currentUser : null;
  }

  /**
   * Attaches the caller of an external-access token call to {@code request} - always the reduced
   * snapshot of {@link CurrentUser#forExternalAccess}, never the person's full identity, and always
   * carrying {@code accessTokenId}; without one it binds nothing and throws. Its one intended
   * caller is the access-token filter of {@code io.opaa.externalaccess}; nothing else binds a
   * caller through it.
   */
  public static void bindExternalAccessCaller(
      HttpServletRequest request, User user, UUID accessTokenId) {
    request.setAttribute(REQUEST_ATTRIBUTE, CurrentUser.forExternalAccess(user, accessTokenId));
  }

  /**
   * The service-account sibling of {@link #bindExternalAccessCaller}: binds the snapshot of {@link
   * CurrentUser#forServiceAccount}, again only for the access-token filter of {@code
   * io.opaa.externalaccess}.
   */
  public static void bindServiceAccountCaller(
      HttpServletRequest request,
      UUID serviceAccountId,
      UUID organizationId,
      String name,
      UUID accessTokenId) {
    request.setAttribute(
        REQUEST_ATTRIBUTE,
        CurrentUser.forServiceAccount(serviceAccountId, organizationId, name, accessTokenId));
  }

  @Override
  public boolean supportsParameter(MethodParameter parameter) {
    return parameter.hasParameterAnnotation(Caller.class)
        && CurrentUser.class.equals(parameter.getParameterType());
  }

  @Override
  public Object resolveArgument(
      MethodParameter parameter,
      ModelAndViewContainer mavContainer,
      NativeWebRequest webRequest,
      WebDataBinderFactory binderFactory) {
    HttpServletRequest request = webRequest.getNativeRequest(HttpServletRequest.class);
    Object attribute = request == null ? null : request.getAttribute(REQUEST_ATTRIBUTE);
    if (!(attribute instanceof CurrentUser currentUser)) {
      // Deliberately does not distinguish "no authentication at all" from "authenticated but
      // UserProvisioningFilter never ran/provisioned" to an external caller - both mean the
      // request carries no caller identity a controller can act on.
      throw new UnauthorizedException("Nicht angemeldet");
    }
    return currentUser;
  }
}
