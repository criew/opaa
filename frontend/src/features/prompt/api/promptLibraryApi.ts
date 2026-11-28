import type {
  AvailablePrompt,
  PromptLibraryRequest,
  PromptLibraryResponse,
  PromptLibraryUpdateRequest,
  PromptRequest,
  PromptResponse,
} from '@/shared/api/types'
import { apiClient, apiRequest } from '@/shared/api/api'

/**
 * The prompt library endpoints. Rights,
 * derivation and space association of a prompt library go through the asset-shell functions in
 * `assetApi.ts` with `assetType = 'PROMPT_LIBRARY'` - there is no type-specific rights path.
 */
export async function getPromptLibraries(): Promise<PromptLibraryResponse[]> {
  return apiRequest(() => apiClient.get<PromptLibraryResponse[]>('/v1/prompt-libraries'))
}

export async function getPromptLibrary(promptLibraryId: string): Promise<PromptLibraryResponse> {
  return apiRequest(() =>
    apiClient.get<PromptLibraryResponse>(`/v1/prompt-libraries/${promptLibraryId}`),
  )
}

export async function createPromptLibrary(
  request: PromptLibraryRequest,
): Promise<PromptLibraryResponse> {
  return apiRequest(() => apiClient.post<PromptLibraryResponse>('/v1/prompt-libraries', request))
}

export async function updatePromptLibrary(
  promptLibraryId: string,
  request: PromptLibraryUpdateRequest,
): Promise<PromptLibraryResponse> {
  return apiRequest(() =>
    apiClient.put<PromptLibraryResponse>(`/v1/prompt-libraries/${promptLibraryId}`, request),
  )
}

export async function deletePromptLibrary(promptLibraryId: string): Promise<void> {
  await apiRequest(() => apiClient.delete(`/v1/prompt-libraries/${promptLibraryId}`))
}

export async function getPrompts(promptLibraryId: string): Promise<PromptResponse[]> {
  return apiRequest(() =>
    apiClient.get<PromptResponse[]>(`/v1/prompt-libraries/${promptLibraryId}/prompts`),
  )
}

export async function getPrompt(
  promptLibraryId: string,
  promptId: string,
): Promise<PromptResponse> {
  return apiRequest(() =>
    apiClient.get<PromptResponse>(`/v1/prompt-libraries/${promptLibraryId}/prompts/${promptId}`),
  )
}

/**
 * The prompts the person can insert in a chat of the space: every prompt of a prompt library that
 * is associated with the space and readable by the person. Without text and variables - those
 * come with the choice, through {@link getPrompt}.
 */
export async function listAvailablePrompts(spaceId: string): Promise<AvailablePrompt[]> {
  return apiRequest(() =>
    apiClient.get<AvailablePrompt[]>('/v1/prompts/available', {
      params: { spaceId },
    }),
  )
}

export async function createPrompt(
  promptLibraryId: string,
  request: PromptRequest,
): Promise<PromptResponse> {
  return apiRequest(() =>
    apiClient.post<PromptResponse>(`/v1/prompt-libraries/${promptLibraryId}/prompts`, request),
  )
}

export async function updatePrompt(
  promptLibraryId: string,
  promptId: string,
  request: PromptRequest,
): Promise<PromptResponse> {
  return apiRequest(() =>
    apiClient.put<PromptResponse>(
      `/v1/prompt-libraries/${promptLibraryId}/prompts/${promptId}`,
      request,
    ),
  )
}

export async function deletePrompt(promptLibraryId: string, promptId: string): Promise<void> {
  await apiRequest(() =>
    apiClient.delete(`/v1/prompt-libraries/${promptLibraryId}/prompts/${promptId}`),
  )
}
