package io.opaa.directory.sync;

import tools.jackson.databind.json.JsonMapper;

/**
 * The persisted form of a {@link SyncReport} in {@code directory_sync_pending_plans.report}, read
 * back by this class alone; round-trip fidelity is the whole contract ({@code
 * DirectorySyncReportCodecTest}).
 */
final class DirectorySyncReportCodec {

  private static final JsonMapper MAPPER = JsonMapper.builder().build();

  private DirectorySyncReportCodec() {}

  static String write(SyncReport report) {
    return MAPPER.writeValueAsString(report);
  }

  static SyncReport read(String json) {
    return MAPPER.readValue(json, SyncReport.class);
  }
}
