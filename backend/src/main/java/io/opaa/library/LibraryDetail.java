package io.opaa.library;

import io.opaa.api.types.AssetRole;
import io.opaa.connection.consent.SourceConsentService.ConsentView;
import io.opaa.indexing.spi.ConnectorData;
import io.opaa.indexing.spi.SourceBlock;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.permission.AssetReach;
import io.opaa.permission.SuccessionFinding;

/**
 * A {@link KnowledgeLibrary} with the caller's role, document count and management detail.
 *
 * @param managementDetail never {@code null}; its fields carry the {@code MANAGER} gate
 * @param diagnosticsLockToggleable per {@code holdsIndependentOwnerRole}, never bypassed for admins
 * @param succession "Nachfolge offen" (ADR-0036, Entscheidung 6), set only by {@code getLibrary}
 */
public record LibraryDetail(
    KnowledgeLibrary library,
    AssetRole myRole,
    long documentCount,
    LibraryManagementDetail managementDetail,
    boolean diagnosticsLockToggleable,
    AssetReach reach,
    String ownerName,
    ConnectorData connectorSettings,
    SuccessionFinding succession,
    LibraryProfileState connectionProfile,
    SourceBlock sourceBlock,
    ConsentView sourceConnection) {

  /** A detail of a library without a source consent of its own. */
  public LibraryDetail(
      KnowledgeLibrary library,
      AssetRole myRole,
      long documentCount,
      LibraryManagementDetail managementDetail,
      boolean diagnosticsLockToggleable,
      AssetReach reach,
      String ownerName,
      ConnectorData connectorSettings,
      SuccessionFinding succession,
      LibraryProfileState connectionProfile,
      SourceBlock sourceBlock) {
    this(
        library,
        myRole,
        documentCount,
        managementDetail,
        diagnosticsLockToggleable,
        reach,
        ownerName,
        connectorSettings,
        succession,
        connectionProfile,
        sourceBlock,
        null);
  }

  /** A detail of a library that is not locked. */
  public LibraryDetail(
      KnowledgeLibrary library,
      AssetRole myRole,
      long documentCount,
      LibraryManagementDetail managementDetail,
      boolean diagnosticsLockToggleable,
      AssetReach reach,
      String ownerName,
      ConnectorData connectorSettings,
      SuccessionFinding succession,
      LibraryProfileState connectionProfile) {
    this(
        library,
        myRole,
        documentCount,
        managementDetail,
        diagnosticsLockToggleable,
        reach,
        ownerName,
        connectorSettings,
        succession,
        connectionProfile,
        null);
  }

  /** A detail without a connection profile. */
  public LibraryDetail(
      KnowledgeLibrary library,
      AssetRole myRole,
      long documentCount,
      LibraryManagementDetail managementDetail,
      boolean diagnosticsLockToggleable,
      AssetReach reach,
      String ownerName,
      ConnectorData connectorSettings,
      SuccessionFinding succession) {
    this(
        library,
        myRole,
        documentCount,
        managementDetail,
        diagnosticsLockToggleable,
        reach,
        ownerName,
        connectorSettings,
        succession,
        null);
  }

  /** A detail without the succession state - what creating and updating a library answer. */
  public LibraryDetail(
      KnowledgeLibrary library,
      AssetRole myRole,
      long documentCount,
      LibraryManagementDetail managementDetail,
      boolean diagnosticsLockToggleable,
      AssetReach reach,
      String ownerName,
      ConnectorData connectorSettings) {
    this(
        library,
        myRole,
        documentCount,
        managementDetail,
        diagnosticsLockToggleable,
        reach,
        ownerName,
        connectorSettings,
        null);
  }

  /** This detail carrying {@code succession}. */
  LibraryDetail withSuccession(SuccessionFinding succession) {
    return new LibraryDetail(
        library,
        myRole,
        documentCount,
        managementDetail,
        diagnosticsLockToggleable,
        reach,
        ownerName,
        connectorSettings,
        succession,
        connectionProfile,
        sourceBlock,
        sourceConnection);
  }
}
