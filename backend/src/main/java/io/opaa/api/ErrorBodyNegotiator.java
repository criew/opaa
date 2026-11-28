package io.opaa.api;

import io.opaa.api.dto.ErrorResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Collections;
import java.util.Enumeration;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.InvalidMediaTypeException;
import org.springframework.http.MediaType;

/**
 * Decides whether an {@link ErrorResponse} body may be attached for the caller's {@code Accept}, by
 * the same test as {@code AbstractMessageConverterMethodProcessor}. Holds only while no other
 * converter writes {@link ErrorResponse} and no {@code @ExceptionHandler} declares {@code
 * produces=} ({@code GlobalExceptionHandlerBodyFunnelTest}); a mapping's {@code produces=} does not
 * matter ({@code GlobalExceptionHandlerProducibleTypesTest}).
 */
class ErrorBodyNegotiator {

  private static final List<MediaType> WRITABLE_TYPES =
      List.of(MediaType.APPLICATION_JSON, MediaType.parseMediaType("application/*+json"));

  boolean acceptsErrorBody(HttpServletRequest request) {
    // A null enumeration violates the servlet contract, but an NPE raised here would re-enter the
    // very path this class closes; an absent Accept is the harmless reading of it.
    Enumeration<String> acceptHeaders = request.getHeaders(HttpHeaders.ACCEPT);
    return acceptsErrorBody(acceptHeaders == null ? List.of() : Collections.list(acceptHeaders));
  }

  /**
   * An absent or empty {@code Accept} means {@code *}/{@code *} and takes the body, mirroring
   * {@code HeaderContentNegotiationStrategy}; an unparsable one takes none, mirroring the same
   * processor's own decision to drop the body of a 4xx/5xx it cannot negotiate.
   */
  boolean acceptsErrorBody(List<String> acceptHeaderValues) {
    List<MediaType> acceptable;
    try {
      acceptable = MediaType.parseMediaTypes(acceptHeaderValues);
    } catch (InvalidMediaTypeException ex) {
      return false;
    }
    if (acceptable.isEmpty()) {
      return true;
    }
    return acceptable.stream()
        .anyMatch(requested -> WRITABLE_TYPES.stream().anyMatch(requested::isCompatibleWith));
  }
}
