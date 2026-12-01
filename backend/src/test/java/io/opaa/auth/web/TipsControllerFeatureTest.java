package io.opaa.auth.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import io.opaa.auth.Tips;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/**
 * Switched off, the quick tour has no routes for the context tips (ADR-0044, Entscheidung 6): a
 * request answers like any unknown address and writes nothing. Without configuration they are
 * there.
 */
class TipsControllerFeatureTest {

  private final ApplicationContextRunner runner =
      new ApplicationContextRunner()
          .withBean(Tips.class, () -> mock(Tips.class))
          .withUserConfiguration(TipsController.class);

  @Test
  void theControllerIsRegisteredWithoutConfiguration() {
    runner.run(context -> assertThat(context).hasSingleBean(TipsController.class));
  }

  @Test
  void theControllerIsNotRegisteredWhenTheFlagIsOff() {
    runner
        .withPropertyValues("opaa.features.quick-tour.enabled=false")
        .run(context -> assertThat(context).hasNotFailed().doesNotHaveBean(TipsController.class));
  }
}
