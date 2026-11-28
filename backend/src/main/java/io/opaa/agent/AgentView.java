package io.opaa.agent;

import io.opaa.api.types.AssetRole;
import io.opaa.asset.AssetResponsibilityView;
import io.opaa.permission.AssetReach;
import io.opaa.permission.SuccessionFinding;
import java.util.List;
import java.util.UUID;

/**
 * An agent as the caller sees it.
 *
 * @param hiddenLibraryCount assigned libraries the caller may not read; counted, never named
 * @param hiddenTemplateCount assigned templates the caller may not read; counted, never named
 * @param instructionReadable content; system administration's management alone does not open it
 */
public record AgentView(
    Agent agent,
    AssetRole myRole,
    List<LibraryRef> libraries,
    int hiddenLibraryCount,
    String ownerName,
    SuccessionFinding succession,
    AssetReach reach,
    boolean instructionReadable,
    List<TemplateRef> templates,
    int hiddenTemplateCount,
    AssetResponsibilityView responsibility) {

  /** A library the caller may read. */
  public record LibraryRef(UUID id, String name) {}

  /** A document template the caller may read. */
  public record TemplateRef(UUID id, String name) {}
}
