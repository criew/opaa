package io.opaa.permission;

import io.opaa.api.types.PermissionTransferScope;
import java.util.Set;

/**
 * What a transfer would move; mandatory before execution and itself an audit event (ADR-0036,
 * Entscheidung 10). {@code sourceLabel} is {@code null} for a person. {@code previewId} is signed
 * ({@link PermissionTransferPreviewToken}) and must belong to the same caller and still stand.
 */
public record PermissionTransferPreview(
    String previewId,
    PermissionSubject source,
    String sourceLabel,
    PermissionSubject target,
    String targetLabel,
    Set<PermissionTransferScope> scope,
    PermissionTransferCounts counts,
    int grantedAssets,
    int spaces) {}
