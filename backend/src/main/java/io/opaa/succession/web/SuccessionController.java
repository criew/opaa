package io.opaa.succession.web;

import io.opaa.api.dto.SuccessionListResponse;
import io.opaa.api.dto.SuccessionSettingsRequest;
import io.opaa.api.dto.SuccessionSettingsResponse;
import io.opaa.api.types.SuccessionKind;
import io.opaa.auth.Caller;
import io.opaa.auth.CurrentUser;
import io.opaa.succession.SuccessionService;
import io.opaa.succession.SuccessionSettingsAdministration;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The operational list of the lifecycle (ADR-0036 Entscheidung 6). No parameter by previous owner
 * or acting person and no sort parameter (Personalrat E1, Z7); the order is fixed, oldest first. The
 * addressee is shown per line, never a filter.
 */
@RestController
@RequestMapping("/api/v1/admin/succession")
public class SuccessionController {

  private final SuccessionService successionService;
  private final SuccessionSettingsAdministration settings;

  public SuccessionController(
      SuccessionService successionService, SuccessionSettingsAdministration settings) {
    this.successionService = successionService;
    this.settings = settings;
  }

  @PreAuthorize("hasRole('SYSTEM_ADMIN')")
  @GetMapping
  public SuccessionListResponse listSuccessionEntries(
      @RequestParam SuccessionKind kind,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "50") int size,
      @Caller CurrentUser caller) {
    return SuccessionResponseMapper.toResponse(
        successionService.list(caller.organizationId(), kind, page, size));
  }

  @GetMapping("/settings")
  public SuccessionSettingsResponse getSuccessionSettings(@Caller CurrentUser caller) {
    return SuccessionResponseMapper.toResponse(settings.current(caller));
  }

  @PutMapping("/settings")
  public SuccessionSettingsResponse updateSuccessionSettings(
      @RequestBody SuccessionSettingsRequest request, @Caller CurrentUser caller) {
    return SuccessionResponseMapper.toResponse(
        settings.change(
            caller, request.getAgingThresholdMonths(), request.getResponsibleLockDays()));
  }
}
