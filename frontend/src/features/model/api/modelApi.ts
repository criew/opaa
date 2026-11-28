import type {
  EmbeddingInfoResponse,
  EmbeddingModelChangeRequest,
  EmbeddingModelDraft,
  EmbeddingModelProbeResponse,
  EmbeddingReindexStatusResponse,
  LlmModelDiscoveryRequest,
  LlmModelDiscoveryResponse,
  LlmModelRequest,
  LlmModelResponse,
  LlmModelTestRequest,
  LlmModelTestResponse,
  LlmModelToolCapabilityRequest,
  LlmModelToolCheckResponse,
  ModelRoleTestRequest,
  RerankModelSettingsRequest,
  RerankModelSettingsResponse,
  TextRecognitionModelSettingsRequest,
  TextRecognitionModelSettingsResponse,
  TextRecognitionTestRequest,
  TextRecognitionTestResponse,
  TranscriptionModelSettingsRequest,
  TranscriptionRealtimeTestRequest,
  TranscriptionModelSettingsResponse,
} from '@/shared/api/types'
import { isAxiosError } from 'axios'
import { apiClient as client, apiRequest, normalizeError } from '@/shared/api/api'

// managed chat models ('s admin API) - SYSTEM_ADMIN only, same as the group/branding
// admin endpoints. The API key is write-only: LlmModelResponse never carries it, only
// apiKeySet (see LlmModelController's Javadoc).
export async function getLlmModels(): Promise<LlmModelResponse[]> {
  return apiRequest(() => client.get<LlmModelResponse[]>('/v1/admin/models'))
}

export async function createLlmModel(request: LlmModelRequest): Promise<LlmModelResponse> {
  return apiRequest(() => client.post<LlmModelResponse>('/v1/admin/models', request))
}

export async function updateLlmModel(
  modelId: string,
  request: LlmModelRequest,
): Promise<LlmModelResponse> {
  return apiRequest(() => client.put<LlmModelResponse>(`/v1/admin/models/${modelId}`, request))
}

export async function deleteLlmModel(modelId: string): Promise<void> {
  await apiRequest(() => client.delete(`/v1/admin/models/${modelId}`))
}

export async function activateLlmModel(modelId: string): Promise<LlmModelResponse> {
  return apiRequest(() => client.post<LlmModelResponse>(`/v1/admin/models/${modelId}/activate`))
}

/** Records whether the model calls tools reliably; UNVERIFIED resets the statement. */
export async function setLlmModelToolCapability(
  modelId: string,
  request: LlmModelToolCapabilityRequest,
): Promise<LlmModelResponse> {
  return apiRequest(() =>
    client.put<LlmModelResponse>(`/v1/admin/models/${modelId}/tool-capability`, request),
  )
}

/** Starts a run of the tool-calling case base against the model; 409 while another check runs. */
export async function startLlmModelToolCheck(
  modelId: string,
  repetitions: number,
): Promise<LlmModelToolCheckResponse> {
  return apiRequest(() =>
    client.post<LlmModelToolCheckResponse>(`/v1/admin/models/${modelId}/tool-checks`, {
      repetitions,
    }),
  )
}

/** The newest check of the model, `null` when there is none. */
export async function getLatestLlmModelToolCheck(
  modelId: string,
): Promise<LlmModelToolCheckResponse | null> {
  try {
    const { data } = await client.get<LlmModelToolCheckResponse>(
      `/v1/admin/models/${modelId}/tool-checks/latest`,
    )
    return data
  } catch (err) {
    if (isAxiosError(err) && err.response?.status === 404) return null
    normalizeError(err)
  }
}

/** The Markdown report of a completed check. */
export async function getLlmModelToolCheckReport(
  modelId: string,
  checkId: string,
): Promise<string> {
  return apiRequest(() =>
    client.get<string>(`/v1/admin/models/${modelId}/tool-checks/${checkId}/report`, {
      responseType: 'text',
    }),
  )
}

export async function testLlmModel(request: LlmModelTestRequest): Promise<LlmModelTestResponse> {
  return apiRequest(() => client.post<LlmModelTestResponse>('/v1/admin/models/test', request))
}

/**
 * Lists the models the endpoint offers. A 200 either way: `success`/`failure` carry the outcome;
 * only a request the backend rejects (400 for the stored-key rule, 404 for an unknown model) throws.
 */
export async function discoverLlmModels(
  request: LlmModelDiscoveryRequest,
): Promise<LlmModelDiscoveryResponse> {
  return apiRequest(() =>
    client.post<LlmModelDiscoveryResponse>('/v1/admin/models/discover', request),
  )
}

// The rerank and transcription model roles: one stored entry each, SYSTEM_ADMIN only. apiKey
// follows the same three-way convention as the chat models; a response carries apiKeySet only.
export async function getRerankModelSettings(): Promise<RerankModelSettingsResponse> {
  return apiRequest(() => client.get<RerankModelSettingsResponse>('/v1/admin/models/rerank'))
}

export async function updateRerankModelSettings(
  request: RerankModelSettingsRequest,
): Promise<RerankModelSettingsResponse> {
  return apiRequest(() =>
    client.put<RerankModelSettingsResponse>('/v1/admin/models/rerank', request),
  )
}

export async function testRerankModel(
  request: ModelRoleTestRequest,
): Promise<LlmModelTestResponse> {
  return apiRequest(() =>
    client.post<LlmModelTestResponse>('/v1/admin/models/rerank/test', request),
  )
}

export async function getTranscriptionModelSettings(): Promise<TranscriptionModelSettingsResponse> {
  return apiRequest(() =>
    client.get<TranscriptionModelSettingsResponse>('/v1/admin/models/transcription'),
  )
}

export async function updateTranscriptionModelSettings(
  request: TranscriptionModelSettingsRequest,
): Promise<TranscriptionModelSettingsResponse> {
  return apiRequest(() =>
    client.put<TranscriptionModelSettingsResponse>('/v1/admin/models/transcription', request),
  )
}

export async function testTranscriptionModel(
  request: ModelRoleTestRequest,
): Promise<LlmModelTestResponse> {
  return apiRequest(() =>
    client.post<LlmModelTestResponse>('/v1/admin/models/transcription/test', request),
  )
}

/** Opens a session of the draft live service without audio and closes it again. */
export async function testTranscriptionRealtimeModel(
  request: TranscriptionRealtimeTestRequest,
): Promise<LlmModelTestResponse> {
  return apiRequest(() =>
    client.post<LlmModelTestResponse>('/v1/admin/models/transcription/realtime/test', request),
  )
}

export async function getTextRecognitionModelSettings(): Promise<TextRecognitionModelSettingsResponse> {
  return apiRequest(() =>
    client.get<TextRecognitionModelSettingsResponse>('/v1/admin/models/text-recognition'),
  )
}

export async function updateTextRecognitionModelSettings(
  request: TextRecognitionModelSettingsRequest,
): Promise<TextRecognitionModelSettingsResponse> {
  return apiRequest(() =>
    client.put<TextRecognitionModelSettingsResponse>('/v1/admin/models/text-recognition', request),
  )
}

export async function testTextRecognitionModel(
  request: TextRecognitionTestRequest,
): Promise<TextRecognitionTestResponse> {
  return apiRequest(() =>
    client.post<TextRecognitionTestResponse>('/v1/admin/models/text-recognition/test', request),
  )
}

export async function getEmbeddingInfo(): Promise<EmbeddingInfoResponse> {
  return apiRequest(() => client.get<EmbeddingInfoResponse>('/v1/admin/models/embedding-info'))
}

// The guided change of the embedding model (ADR-0061): probe and preview, confirmation, discard
// and endpoint change. The key is write-only: omitted keeps the stored one, '' sends none.
export async function probeEmbeddingModelChange(
  draft: EmbeddingModelDraft,
): Promise<EmbeddingModelProbeResponse> {
  return apiRequest(() =>
    client.post<EmbeddingModelProbeResponse>('/v1/admin/models/embedding/probe', draft),
  )
}

export async function startEmbeddingModelChange(
  request: EmbeddingModelChangeRequest,
): Promise<EmbeddingReindexStatusResponse> {
  return apiRequest(() =>
    client.post<EmbeddingReindexStatusResponse>('/v1/admin/models/embedding/change', request),
  )
}

export async function discardEmbeddingModelChange(): Promise<EmbeddingReindexStatusResponse> {
  return apiRequest(() =>
    client.delete<EmbeddingReindexStatusResponse>('/v1/admin/models/embedding/change'),
  )
}

export async function changeEmbeddingModelEndpoint(
  draft: EmbeddingModelDraft,
): Promise<EmbeddingReindexStatusResponse> {
  return apiRequest(() =>
    client.put<EmbeddingReindexStatusResponse>('/v1/admin/models/embedding/endpoint', draft),
  )
}
