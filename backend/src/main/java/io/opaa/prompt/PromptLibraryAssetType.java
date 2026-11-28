package io.opaa.prompt;

import io.opaa.api.types.AuditEventType;
import io.opaa.api.types.AuditObjectType;
import io.opaa.asset.AssetTypeDefinition;
import io.opaa.common.Feature;
import io.opaa.common.FeatureFlags;
import io.opaa.permission.AssetType;
import org.springframework.stereotype.Component;

/**
 * The prompt library's declaration on the asset shell; it restricts no reach. Active only while
 * {@link Feature#PROMPT_LIBRARIES} is on; switched off, the type stays registered so ownership
 * transfer, removals and audit still handle existing prompt libraries.
 */
@Component
class PromptLibraryAssetType implements AssetTypeDefinition {

  private final FeatureFlags featureFlags;

  PromptLibraryAssetType(FeatureFlags featureFlags) {
    this.featureFlags = featureFlags;
  }

  @Override
  public boolean enabled() {
    return featureFlags.isEnabled(Feature.PROMPT_LIBRARIES);
  }

  @Override
  public AssetType assetType() {
    return PromptLibrary.ASSET_TYPE;
  }

  @Override
  public AuditObjectType auditObjectType() {
    return AuditObjectType.PROMPT_LIBRARY;
  }

  @Override
  public AuditEventType createdAuditEventType() {
    return AuditEventType.PROMPT_LIBRARY_CREATED;
  }

  @Override
  public String singular() {
    return "Prompt-Bibliothek";
  }

  @Override
  public String plural() {
    return "Prompt-Bibliotheken";
  }
}
