package io.opaa.auth.web;

import io.opaa.api.dto.UserSummaryResponse;
import io.opaa.auth.Caller;
import io.opaa.auth.CurrentUser;
import io.opaa.auth.User;
import io.opaa.auth.UserService;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * User search for the member and grant pickers, open to every authenticated member of the
 * organization, unlike the {@code SYSTEM_ADMIN}-only {@link AdminController} list. Returns the
 * narrower {@link UserSummaryResponse} (id, email, display name; no {@code systemRole}).
 */
@RestController
@RequestMapping("/api/v1/users")
public class UserSearchController {

  private final UserService userService;

  public UserSearchController(UserService userService) {
    this.userService = userService;
  }

  // Query is required in practice - see UserService#searchInOrganization, which returns an empty
  // list rather than the whole organization for a missing or too-short one.
  @GetMapping
  public List<UserSummaryResponse> listUsers(
      @Caller CurrentUser caller, @RequestParam(required = false) String query) {
    List<User> found = userService.searchInOrganization(caller.organizationId(), query);
    Map<UUID, String> providerNames = userService.providerNamesOf(found);
    return found.stream().map(user -> toResponse(user, providerNames.get(user.getId()))).toList();
  }

  private UserSummaryResponse toResponse(User user, String providerName) {
    return new UserSummaryResponse(user.getId(), user.getEmail(), user.getDisplayName())
        .providerName(providerName);
  }
}
