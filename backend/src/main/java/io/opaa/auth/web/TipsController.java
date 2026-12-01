package io.opaa.auth.web;

import io.opaa.api.dto.TipSeenRequest;
import io.opaa.api.dto.TipsSettingRequest;
import io.opaa.auth.Caller;
import io.opaa.auth.CurrentUser;
import io.opaa.auth.Tips;
import io.opaa.common.ConditionalOnFeature;
import io.opaa.common.Feature;
import io.opaa.observability.UnobservedRoutes;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * The context tips of the caller's own account and of no other: the switch, a seen tip and the
 * reset. Registered only while the quick tour is switched on (ADR-0044), like the hint of the tour;
 * its routes are {@link UnobservedRoutes}: no request line, no HTTP meter, no span.
 */
@RestController
@ConditionalOnFeature(Feature.QUICK_TOUR)
public class TipsController {

  private final Tips tips;

  public TipsController(Tips tips) {
    this.tips = tips;
  }

  @PutMapping(UnobservedRoutes.TIPS)
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void setEnabled(
      @Caller CurrentUser caller, @Valid @RequestBody TipsSettingRequest request) {
    tips.setEnabled(caller.id(), request.getEnabled());
  }

  @PutMapping(UnobservedRoutes.TIPS_SEEN)
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void markSeen(@Caller CurrentUser caller, @Valid @RequestBody TipSeenRequest request) {
    tips.markSeen(caller.id(), request.getTip());
  }

  @DeleteMapping(UnobservedRoutes.TIPS_SEEN)
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void resetSeen(@Caller CurrentUser caller) {
    tips.resetSeen(caller.id());
  }
}
