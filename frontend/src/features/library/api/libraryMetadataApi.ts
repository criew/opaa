import type {
  CoreContextPrefixRequest,
  CoreContextPrefixResponse,
  MetadataChangeImpactResponse,
  MetadataChangeKind,
  BulkMetadataValueRequest,
  BulkMetadataValueResponse,
  DocumentMetadataFieldResponse,
  DocumentMetadataResponse,
  DocumentTypeVocabularyResponse,
  CreateLibraryMetadataFieldRequest,
  LibraryMetadataFieldResponse,
  LibraryMetadataFieldValueRequest,
  LibraryMetadataFieldsResponse,
  MetadataFieldUsageResponse,
  RemapLibraryMetadataFieldValueResponse,
  LibraryMetadataSchemaRunResponse,
  UpdateLibraryMetadataFieldRequest,
  LibraryMetadataExtractionSettingsRequest,
  LibraryMetadataExtractionSettingsResponse,
  LibraryMetadataQualityResponse,
  LibraryMetadataSampleResponse,
  MetadataValueRequest,
} from '@/shared/api/types'
import { apiClient as client, apiRequest, normalizeError } from '@/shared/api/api'

// manual metadata correction - every core field of a document with its provenance.
export async function getDocumentMetadata(
  libraryId: string,
  documentId: string,
): Promise<DocumentMetadataResponse> {
  return apiRequest(() =>
    client.get<DocumentMetadataResponse>(
      `/v1/libraries/${libraryId}/documents/${documentId}/metadata`,
    ),
  )
}

export async function setDocumentMetadataValue(
  libraryId: string,
  documentId: string,
  fieldKey: string,
  value: MetadataValueRequest,
): Promise<DocumentMetadataFieldResponse> {
  return apiRequest(() =>
    client.put<DocumentMetadataFieldResponse>(
      `/v1/libraries/${libraryId}/documents/${documentId}/metadata/${fieldKey}`,
      value,
    ),
  )
}

export async function deleteDocumentMetadataValue(
  libraryId: string,
  documentId: string,
  fieldKey: string,
): Promise<void> {
  await apiRequest(() =>
    client.delete(`/v1/libraries/${libraryId}/documents/${documentId}/metadata/${fieldKey}`),
  )
}

export async function bulkSetDocumentMetadata(
  libraryId: string,
  request: BulkMetadataValueRequest,
): Promise<BulkMetadataValueResponse> {
  return apiRequest(() =>
    client.post<BulkMetadataValueResponse>(
      `/v1/libraries/${libraryId}/documents/metadata/bulk`,
      request,
    ),
  )
}

/** the two model-backed extraction switches of a library, with the chat role behind them. */
export async function getLibraryMetadataExtractionSettings(
  libraryId: string,
): Promise<LibraryMetadataExtractionSettingsResponse> {
  return apiRequest(() =>
    client.get<LibraryMetadataExtractionSettingsResponse>(
      `/v1/libraries/${libraryId}/metadata/extraction-settings`,
    ),
  )
}

export async function updateLibraryMetadataExtractionSettings(
  libraryId: string,
  request: LibraryMetadataExtractionSettingsRequest,
): Promise<LibraryMetadataExtractionSettingsResponse> {
  return apiRequest(() =>
    client.put<LibraryMetadataExtractionSettingsResponse>(
      `/v1/libraries/${libraryId}/metadata/extraction-settings`,
      request,
    ),
  )
}

/** the Extraktionsgüte per field plus the Zählwerk of the model-backed extraction. */
export async function getLibraryMetadataQuality(
  libraryId: string,
): Promise<LibraryMetadataQualityResponse> {
  return apiRequest(() =>
    client.get<LibraryMetadataQualityResponse>(`/v1/libraries/${libraryId}/metadata/quality`),
  )
}

/** the Stichproben-Export for the Handauswertung; management right. */
export async function getLibraryMetadataSample(
  libraryId: string,
  size = 100,
): Promise<LibraryMetadataSampleResponse> {
  return apiRequest(() =>
    client.get<LibraryMetadataSampleResponse>(`/v1/libraries/${libraryId}/metadata/sample`, {
      params: { size },
    }),
  )
}

/**
 * the library's own metadata fields with their configured value lists. Schema, not an
 * aggregate - readable by everyone who may use the library.
 */
export async function listLibraryMetadataFields(
  libraryId: string,
): Promise<LibraryMetadataFieldsResponse> {
  return apiRequest(() =>
    client.get<LibraryMetadataFieldsResponse>(`/v1/libraries/${libraryId}/metadata-fields`),
  )
}

export async function createLibraryMetadataField(
  libraryId: string,
  request: CreateLibraryMetadataFieldRequest,
): Promise<LibraryMetadataFieldResponse> {
  return apiRequest(() =>
    client.post<LibraryMetadataFieldResponse>(
      `/v1/libraries/${libraryId}/metadata-fields`,
      request,
    ),
  )
}

export async function updateLibraryMetadataField(
  libraryId: string,
  fieldKey: string,
  request: UpdateLibraryMetadataFieldRequest,
): Promise<LibraryMetadataFieldResponse> {
  return apiRequest(() =>
    client.put<LibraryMetadataFieldResponse>(
      `/v1/libraries/${libraryId}/metadata-fields/${fieldKey}`,
      request,
    ),
  )
}

/**
 * Retires the field and works its documents off in Chargen. 204 means the field is already gone,
 * 202 carries the remaining work - the caller then continues with
 * {@link runLibraryMetadataSchemaChanges}.
 */
export async function deleteLibraryMetadataField(
  libraryId: string,
  fieldKey: string,
): Promise<LibraryMetadataSchemaRunResponse | null> {
  try {
    const { data, status } = await client.delete<LibraryMetadataSchemaRunResponse | ''>(
      `/v1/libraries/${libraryId}/metadata-fields/${fieldKey}`,
    )
    return status === 202 && data ? data : null
  } catch (err) {
    normalizeError(err)
  }
}

/**
 * One Charge of the library's pending value mappings and field deletions, repeated until
 * `complete` exactly like the Nachlauf batches: stopping the repetition is the pause, the next
 * call the resumption, and a Charge over documents already rewritten does nothing.
 */
export async function runLibraryMetadataSchemaChanges(
  libraryId: string,
  batchSize?: number,
): Promise<LibraryMetadataSchemaRunResponse> {
  return apiRequest(() =>
    client.post<LibraryMetadataSchemaRunResponse>(
      `/v1/libraries/${libraryId}/metadata-fields/schema-changes/run`,
      batchSize == null ? {} : { batchSize },
    ),
  )
}

/** The Folgekosten of a deletion: how many documents carry a value for this field. */
export async function getLibraryMetadataFieldUsage(
  libraryId: string,
  fieldKey: string,
): Promise<MetadataFieldUsageResponse> {
  return apiRequest(() =>
    client.get<MetadataFieldUsageResponse>(
      `/v1/libraries/${libraryId}/metadata-fields/${fieldKey}/usage`,
    ),
  )
}

export async function addLibraryMetadataFieldValue(
  libraryId: string,
  fieldKey: string,
  request: LibraryMetadataFieldValueRequest,
): Promise<LibraryMetadataFieldResponse> {
  return apiRequest(() =>
    client.post<LibraryMetadataFieldResponse>(
      `/v1/libraries/${libraryId}/metadata-fields/${fieldKey}/values`,
      request,
    ),
  )
}

export async function relabelLibraryMetadataFieldValue(
  libraryId: string,
  fieldKey: string,
  code: string,
  label: string,
): Promise<LibraryMetadataFieldResponse> {
  return apiRequest(() =>
    client.patch<LibraryMetadataFieldResponse>(
      `/v1/libraries/${libraryId}/metadata-fields/${fieldKey}/values/${encodeURIComponent(code)}`,
      { label },
    ),
  )
}

/** The number that stands before the confirmation of a mapping. */
export async function getLibraryMetadataFieldValueUsage(
  libraryId: string,
  fieldKey: string,
  code: string,
): Promise<MetadataFieldUsageResponse> {
  return apiRequest(() =>
    client.get<MetadataFieldUsageResponse>(
      `/v1/libraries/${libraryId}/metadata-fields/${fieldKey}/values/${encodeURIComponent(code)}/usage`,
    ),
  )
}

/** Removes a value together with its confirmed mapping; targetCode null maps onto "leer". */
export async function remapLibraryMetadataFieldValue(
  libraryId: string,
  fieldKey: string,
  code: string,
  targetCode: string | null,
): Promise<RemapLibraryMetadataFieldValueResponse> {
  return apiRequest(() =>
    client.post<RemapLibraryMetadataFieldValueResponse>(
      `/v1/libraries/${libraryId}/metadata-fields/${fieldKey}/values/${encodeURIComponent(code)}/remap`,
      { targetCode },
    ),
  )
}

/**
 * The Folgekosten of a planned schema change, before it is saved: documents, chunks, embedding
 * calls and expected runtime. Read-only - asking changes nothing.
 */
export async function getMetadataChangeImpact(
  libraryId: string,
  fieldKey: string,
  change: MetadataChangeKind,
  valueCode?: string,
): Promise<MetadataChangeImpactResponse> {
  return apiRequest(() =>
    client.get<MetadataChangeImpactResponse>(
      `/v1/libraries/${libraryId}/metadata-fields/change-impact`,
      { params: { fieldKey, change, ...(valueCode ? { valueCode } : {}) } },
    ),
  )
}

/**
 * Switches the Kontextpräfix-Wirkstelle of the two switchable core fields. Saving moves no
 * bestand; the Nachlauf is started separately on the administration page.
 */
export async function updateCoreContextPrefix(
  libraryId: string,
  request: CoreContextPrefixRequest,
): Promise<CoreContextPrefixResponse> {
  return apiRequest(() =>
    client.put<CoreContextPrefixResponse>(
      `/v1/libraries/${libraryId}/metadata-fields/core-context-prefix`,
      request,
    ),
  )
}

export async function getDocumentTypeVocabulary(): Promise<DocumentTypeVocabularyResponse> {
  return apiRequest(() => client.get<DocumentTypeVocabularyResponse>('/v1/metadata/document-types'))
}
