/**
 * The chunk metadata keys carrying schema metadata (core, library and format fields with precision
 * and presence marks), matching the backend's `CoreMetadataChunkKeys`, `LibraryMetadataFieldKeys`
 * and `FormatMetadataField`.
 */
const CORE_FIELD_KEYS = new Set(['doc_type', 'doc_date', 'doc_date_precision'])
const FIELD_KEY_PREFIXES = ['lf_', 'lfp_', 'lfs_', 'ff_', 'ffs_']

export function isSchemaMetadataChunkKey(key: string): boolean {
  return CORE_FIELD_KEYS.has(key) || FIELD_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))
}

/**
 * The chunk metadata entries a page shows, sorted by key; with metadata switched off (ADR-0044)
 * without the schema keys an older chunk may still carry.
 */
export function visibleChunkMetadata(
  metadata: Record<string, unknown>,
  metadataEnabled: boolean,
): Array<[string, unknown]> {
  return Object.entries(metadata)
    .filter(([key]) => metadataEnabled || !isSchemaMetadataChunkKey(key))
    .sort(([a], [b]) => a.localeCompare(b))
}
