package io.opaa.auth.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import io.opaa.account.LocalAccountSelfDisclosure;
import io.opaa.api.dto.UserInfoResponse;
import io.opaa.api.types.SystemRole;
import io.opaa.api.types.Tip;
import io.opaa.auth.CurrentUser;
import io.opaa.auth.QuickTourHint;
import io.opaa.auth.Tips;
import java.util.EnumSet;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class UserInfoControllerTest {

  @Test
  void meAnswersFromTheCallerSnapshotTheCreationReasonAndTheQuickTourHint() {
    UUID id = UUID.randomUUID();
    CurrentUser caller =
        CurrentUser.of(id, UUID.randomUUID(), SystemRole.AUDITOR, "Admin", "admin@opaa.local");
    LocalAccountSelfDisclosure disclosure = mock(LocalAccountSelfDisclosure.class);
    when(disclosure.createdReasonOf(id)).thenReturn(Optional.of("Notanker-Konto"));
    QuickTourHint quickTourHint = mock(QuickTourHint.class);
    when(quickTourHint.isDone(id)).thenReturn(true);
    Tips tips = mock(Tips.class);
    when(tips.stateOf(id)).thenReturn(new Tips.State(true, EnumSet.of(Tip.PROMPTS)));

    UserInfoResponse response = new UserInfoController(disclosure, quickTourHint, tips).me(caller);

    assertThat(response.getId()).isEqualTo(id);
    assertThat(response.getEmail()).isEqualTo("admin@opaa.local");
    assertThat(response.getDisplayName()).isEqualTo("Admin");
    assertThat(response.getSystemRole()).isEqualTo("AUDITOR");
    assertThat(response.getCreatedReason()).isEqualTo("Notanker-Konto");
    assertThat(response.getQuickTourHintDone()).isTrue();
    assertThat(response.getTipsEnabled()).isTrue();
    assertThat(response.getSeenTips()).containsExactly(Tip.PROMPTS);
  }

  // An account of an identity provider has no local_credentials row at all; "absent" must read as
  // "no creation reason", never as an error.
  @Test
  void leavesTheCreationReasonOutForAnAccountOfAnIdentityProvider() {
    CurrentUser caller =
        CurrentUser.of(UUID.randomUUID(), UUID.randomUUID(), SystemRole.USER, "Erika", "e@x.test");
    LocalAccountSelfDisclosure disclosure = mock(LocalAccountSelfDisclosure.class);
    when(disclosure.createdReasonOf(caller.id())).thenReturn(Optional.empty());
    Tips tips = mock(Tips.class);
    when(tips.stateOf(caller.id())).thenReturn(new Tips.State(true, EnumSet.noneOf(Tip.class)));

    UserInfoResponse response =
        new UserInfoController(disclosure, mock(QuickTourHint.class), tips).me(caller);

    assertThat(response.getCreatedReason()).isNull();
    assertThat(response.getQuickTourHintDone()).isFalse();
  }
}
