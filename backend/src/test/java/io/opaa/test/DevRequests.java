package io.opaa.test;

import io.opaa.auth.DevAuthFilter;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/** MockMvc requests as a dev-profile user, signed in through {@link DevAuthFilter}. */
public final class DevRequests {

  private DevRequests() {}

  /** {@code request} as {@code user}, with a JSON body. */
  public static MockHttpServletRequestBuilder as(
      String user, MockHttpServletRequestBuilder request) {
    return request
        .header(DevAuthFilter.DEV_USER_HEADER, user)
        .contentType(MediaType.APPLICATION_JSON);
  }

  /** Signs a request in as the dev user {@code subject}. */
  public static RequestPostProcessor devUser(String subject) {
    return request -> {
      request.addHeader(DevAuthFilter.DEV_USER_HEADER, subject);
      return request;
    };
  }
}
