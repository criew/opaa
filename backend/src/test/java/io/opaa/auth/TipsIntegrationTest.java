package io.opaa.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.micrometer.core.instrument.Meter;
import io.micrometer.core.instrument.MeterRegistry;
import io.opaa.api.types.Tip;
import io.opaa.compliance.SelfDisclosureSubject;
import io.opaa.test.CapturingSelfDisclosureSink;
import io.opaa.test.OpaaIntegrationTest;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/**
 * The context tips against Postgres: every account starts with tips on and none seen, the person
 * changes her own account only and idempotently, switch and seen tips are independent, a write
 * changes no other column and leaves no audit entry and no meter of the route, and the person's own
 * self-disclosure carries both values. Works on the two development accounts and puts back what it
 * changed.
 */
@OpaaIntegrationTest
class TipsIntegrationTest {

  private static final String TIPS = "/api/v1/me/tips";
  private static final String SEEN = "/api/v1/me/tips/seen";
  private static final String ME = "/api/v1/auth/me";

  @Autowired private MockMvc mockMvc;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private UserRepository users;
  @Autowired private Tips tips;
  @Autowired private AccountSelfDisclosureExporter exporter;
  @Autowired private MeterRegistry meterRegistry;

  private User person;
  private User colleague;

  @BeforeEach
  void setUp() throws Exception {
    mockMvc.perform(get(ME).with(dev("dev-user"))).andExpect(status().isOk());
    mockMvc.perform(get(ME).with(dev("dev-admin"))).andExpect(status().isOk());
    person = users.findBySubjectAndIssuer("dev-user", "opaa-dev").orElseThrow();
    colleague = users.findBySubjectAndIssuer("dev-admin", "opaa-dev").orElseThrow();
    resetTips();
  }

  @AfterEach
  void tearDown() {
    resetTips();
  }

  private void resetTips() {
    for (User user : List.of(person, colleague)) {
      jdbc.update("UPDATE users SET tips_off = NULL, tips_seen = NULL WHERE id = ?", user.getId());
    }
  }

  @Test
  void thePersonMarksSeenTipsForHerOwnAccountOnlyAndIdempotently() throws Exception {
    mockMvc
        .perform(get(ME).with(dev("dev-user")))
        .andExpect(jsonPath("$.tipsEnabled").value(true))
        .andExpect(jsonPath("$.seenTips").isEmpty());

    markSeen("dev-user", "CHECK_SOURCES");
    markSeen("dev-user", "CHECK_SOURCES");
    markSeen("dev-user", "CATALOG");

    mockMvc
        .perform(get(ME).with(dev("dev-user")))
        .andExpect(jsonPath("$.seenTips.length()").value(2));
    assertThat(tips.stateOf(person.getId()).seen())
        .containsExactlyInAnyOrder(Tip.CHECK_SOURCES, Tip.CATALOG);
    assertThat(tips.stateOf(colleague.getId()).seen()).isEmpty();
  }

  @Test
  void theSwitchAndTheResetAreIndependentOfEachOther() throws Exception {
    markSeen("dev-user", "PROMPTS");
    mockMvc
        .perform(
            put(TIPS)
                .with(dev("dev-user"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"enabled\":false}"))
        .andExpect(status().isNoContent());

    assertThat(tips.stateOf(person.getId())).isEqualTo(new Tips.State(false, Set.of(Tip.PROMPTS)));

    mockMvc.perform(delete(SEEN).with(dev("dev-user"))).andExpect(status().isNoContent());

    assertThat(tips.stateOf(person.getId())).isEqualTo(new Tips.State(false, Set.of()));
    assertThat(tips.stateOf(colleague.getId())).isEqualTo(new Tips.State(true, Set.of()));
  }

  @Test
  void anUnknownTipIsRejected() throws Exception {
    mockMvc
        .perform(
            put(SEEN)
                .with(dev("dev-user"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"tip\":\"NO_SUCH_TIP\"}"))
        .andExpect(status().isBadRequest());

    assertThat(tips.stateOf(person.getId()).seen()).isEmpty();
  }

  @Test
  void aStoredValueThisReleaseDoesNotKnowIsLeftOut() {
    jdbc.update("UPDATE users SET tips_seen = '{CATALOG,LATER_TIP}' WHERE id = ?", person.getId());

    assertThat(tips.stateOf(person.getId()).seen()).containsExactly(Tip.CATALOG);
  }

  @Test
  void writingChangesNoOtherColumnAndLeavesNoAuditEntryAndNoMeterOfTheRoute() throws Exception {
    String before = rowWithoutTips(person.getId());
    long auditBefore = count("SELECT count(*) FROM audit_log");

    markSeen("dev-user", "NOTIFICATIONS");
    mockMvc
        .perform(
            put(TIPS)
                .with(dev("dev-user"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"enabled\":false}"))
        .andExpect(status().isNoContent());
    mockMvc.perform(delete(SEEN).with(dev("dev-user"))).andExpect(status().isNoContent());

    assertThat(rowWithoutTips(person.getId())).isEqualTo(before);
    assertThat(count("SELECT count(*) FROM audit_log")).isEqualTo(auditBefore);
    for (Meter meter : meterRegistry.getMeters()) {
      assertThat(meter.getId().getTag("uri"))
          .as("uri tag of meter %s", meter.getId().getName())
          .isNotIn(TIPS, SEEN);
    }
  }

  @Test
  void theOwnSelfDisclosureCarriesTheSwitchAndTheSeenTips() throws Exception {
    assertThat(exportOf(person).records("account"))
        .singleElement()
        .satisfies(
            record ->
                assertThat(record)
                    .containsEntry("tipsEnabled", true)
                    .containsEntry("seenTips", List.of()));

    tips.markSeen(person.getId(), Tip.CATALOG);
    tips.setEnabled(person.getId(), false);

    assertThat(exportOf(person).records("account"))
        .singleElement()
        .satisfies(
            record ->
                assertThat(record)
                    .containsEntry("tipsEnabled", false)
                    .containsEntry("seenTips", List.of("CATALOG")));
  }

  private void markSeen(String devUser, String tip) throws Exception {
    mockMvc
        .perform(
            put(SEEN)
                .with(dev(devUser))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"tip\":\"" + tip + "\"}"))
        .andExpect(status().isNoContent());
  }

  private CapturingSelfDisclosureSink exportOf(User user) throws Exception {
    CapturingSelfDisclosureSink sink =
        new CapturingSelfDisclosureSink(AccountSelfDisclosureExporter.CATEGORY);
    exporter.export(new SelfDisclosureSubject(user.getId(), user.getOrganizationId()), sink);
    return sink;
  }

  private String rowWithoutTips(UUID account) {
    return jdbc.queryForObject(
        "SELECT (to_jsonb(u) - 'tips_off' - 'tips_seen')::text FROM users u WHERE id = ?",
        String.class,
        account);
  }

  private long count(String sql) {
    Long count = jdbc.queryForObject(sql, Long.class);
    return count == null ? 0 : count;
  }

  private static RequestPostProcessor dev(String devUser) {
    return request -> {
      request.addHeader(DevAuthFilter.DEV_USER_HEADER, devUser);
      return request;
    };
  }
}
