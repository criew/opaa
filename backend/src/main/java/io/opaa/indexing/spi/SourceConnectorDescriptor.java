package io.opaa.indexing.spi;

import io.opaa.knowledge.SourceType;
import java.time.Duration;
import java.util.Objects;

/**
 * What a {@link SourceConnector} is, so the administration need not branch on the source type
 * (ADR-0038); listed by {@code GET /source-types}.
 *
 * @param remote whether {@code filePath} names a remote only the connector run can read again
 * @param uploads whether the library is curated by uploads; only {@link SourceType#UPLOAD} may
 * @param fullSyncInterval factory default of the full-reconciliation rhythm; {@code null} when every
 *     run reconciles in full
 * @param dataFlow id of the compliance manifest's {@code dataFlows} entry; {@code null} for none
 */
public record SourceConnectorDescriptor(
    SourceType type,
    String displayName,
    boolean indexingRun,
    boolean remote,
    boolean deepLink,
    boolean uploads,
    PushIntake pushIntake,
    Duration fullSyncInterval,
    ProfileDeclaration profileDeclaration,
    String dataFlow) {

  public SourceConnectorDescriptor {
    Objects.requireNonNull(type, "type");
    Objects.requireNonNull(displayName, "displayName");
    Objects.requireNonNull(profileDeclaration, "profileDeclaration");
    if (deepLink && !remote) {
      throw new IllegalArgumentException("only a remote document can carry a deep link");
    }
    if (uploads && (indexingRun || remote)) {
      throw new IllegalArgumentException("a library filled by uploads has no run and no remote");
    }
    if (profileDeclaration.serviceAccountKey() != null && !remote) {
      throw new IllegalArgumentException(
          "only a remote source signs in with a service account key");
    }
    if (dataFlow != null && (dataFlow.isBlank() || !remote)) {
      throw new IllegalArgumentException("only a remote source opens a data flow, named by its id");
    }
  }

  /** A connector without profiles. */
  public SourceConnectorDescriptor(
      SourceType type,
      String displayName,
      boolean indexingRun,
      boolean remote,
      boolean deepLink,
      boolean uploads,
      PushIntake pushIntake,
      Duration fullSyncInterval) {
    this(
        type,
        displayName,
        indexingRun,
        remote,
        deepLink,
        uploads,
        pushIntake,
        fullSyncInterval,
        ProfileDeclaration.forbidden(),
        null);
  }

  /**
   * A run-based connector whose documents are remote addresses a reader can open, without push
   * intake or full-sync rhythm; the {@code with...} methods adjust it.
   */
  public static SourceConnectorDescriptor remoteRun(SourceType type, String displayName) {
    return new SourceConnectorDescriptor(type, displayName, true, true, true, false, null, null);
  }

  /** A run-based connector over files this machine reads itself. */
  public static SourceConnectorDescriptor localRun(SourceType type, String displayName) {
    return new SourceConnectorDescriptor(type, displayName, true, false, false, false, null, null);
  }

  /** The library curated through uploads, without run and without source configuration. */
  public static SourceConnectorDescriptor acceptingUploads(SourceType type, String displayName) {
    return new SourceConnectorDescriptor(type, displayName, false, false, false, true, null, null);
  }

  public SourceConnectorDescriptor withoutDeepLink() {
    return new SourceConnectorDescriptor(
        type,
        displayName,
        indexingRun,
        remote,
        false,
        uploads,
        pushIntake,
        fullSyncInterval,
        profileDeclaration,
        dataFlow);
  }

  public SourceConnectorDescriptor withPushIntake(PushIntake intake) {
    return new SourceConnectorDescriptor(
        type,
        displayName,
        indexingRun,
        remote,
        deepLink,
        uploads,
        intake,
        fullSyncInterval,
        profileDeclaration,
        dataFlow);
  }

  public SourceConnectorDescriptor withFullSyncInterval(Duration interval) {
    return new SourceConnectorDescriptor(
        type,
        displayName,
        indexingRun,
        remote,
        deepLink,
        uploads,
        pushIntake,
        interval,
        profileDeclaration,
        dataFlow);
  }

  /** The connector stands to connection profiles as {@code declaration} says. */
  public SourceConnectorDescriptor withProfiles(ProfileDeclaration declaration) {
    return new SourceConnectorDescriptor(
        type,
        displayName,
        indexingRun,
        remote,
        deepLink,
        uploads,
        pushIntake,
        fullSyncInterval,
        declaration,
        dataFlow);
  }

  /** The connector reads its source through the manifest's data flow {@code flow}. */
  public SourceConnectorDescriptor withDataFlow(String flow) {
    return new SourceConnectorDescriptor(
        type,
        displayName,
        indexingRun,
        remote,
        deepLink,
        uploads,
        pushIntake,
        fullSyncInterval,
        profileDeclaration,
        flow);
  }

  /** Whether a library of this connector may be connected through a profile. */
  public boolean admitsProfiles() {
    return profileDeclaration.admitsProfiles();
  }
}
