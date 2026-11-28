import axios from 'axios'
import type {
  AgentCreateRequest,
  AgentDirectoryResponse,
  AgentResponse,
  AgentSettingsResponse,
  AgentSettingsUpdateRequest,
  AgentUpdateRequest,
  AssetResponsibilityResponse,
  AvailableAgent,
  DocumentTemplateResponse,
  LibraryListResponse,
} from '@/shared/api/types'
import { apiClient, apiRequest } from '@/shared/api/api'

/**
 * The agent endpoints. Rights, derivation and space association of an agent go through the
 * asset-shell functions with `assetType = 'AGENT'` - there is no type-specific rights path.
 */
export async function getAgents(): Promise<AgentResponse[]> {
  return apiRequest(() => apiClient.get<AgentResponse[]>('/v1/agents'))
}

/** The agents the person can choose in a chat of the space; empty while agents are switched off. */
export async function listAvailableAgents(spaceId: string): Promise<AvailableAgent[]> {
  return apiRequest(() =>
    apiClient.get<AvailableAgent[]>('/v1/agents/available', {
      params: { spaceId },
    }),
  )
}

export async function getAgent(agentId: string): Promise<AgentResponse> {
  return apiRequest(() => apiClient.get<AgentResponse>(`/v1/agents/${agentId}`))
}

export async function createAgent(request: AgentCreateRequest): Promise<AgentResponse> {
  return apiRequest(() => apiClient.post<AgentResponse>('/v1/agents', request))
}

export async function updateAgent(
  agentId: string,
  request: AgentUpdateRequest,
): Promise<AgentResponse> {
  return apiRequest(() => apiClient.put<AgentResponse>(`/v1/agents/${agentId}`, request))
}

/** Locks the agent with a reason (system administration only). */
export async function lockAgent(
  agentId: string,
  reason: string,
): Promise<AssetResponsibilityResponse> {
  return apiRequest(() =>
    apiClient.put<AssetResponsibilityResponse>(`/v1/agents/${agentId}/lock`, { reason }),
  )
}

/** Lifts the lock of the agent (system administration only). */
export async function unlockAgent(agentId: string): Promise<AssetResponsibilityResponse> {
  return apiRequest(() =>
    apiClient.delete<AssetResponsibilityResponse>(`/v1/agents/${agentId}/lock`),
  )
}

export async function deleteAgent(agentId: string): Promise<void> {
  await apiRequest(() => apiClient.delete(`/v1/agents/${agentId}`))
}

/** The knowledge libraries the person may read - the only ones she can assign to an agent. */
export async function getReadableLibraries(): Promise<LibraryListResponse[]> {
  return apiRequest(() => apiClient.get<LibraryListResponse[]>('/v1/libraries'))
}

/** The document templates the caller may read: those an agent may be given. */
export async function getReadableTemplates(): Promise<DocumentTemplateResponse[]> {
  return apiRequest(() => apiClient.get<DocumentTemplateResponse[]>('/v1/document-templates'))
}

// /system/agents - SYSTEM_ADMIN only.
export async function getAgentSettings(): Promise<AgentSettingsResponse> {
  return apiRequest(() => apiClient.get<AgentSettingsResponse>('/v1/system/agents'))
}

export async function updateAgentSettings(
  request: AgentSettingsUpdateRequest,
): Promise<AgentSettingsResponse> {
  return apiRequest(() => apiClient.put<AgentSettingsResponse>('/v1/system/agents', request))
}

/**
 * The agent directory - every agent and template of the organization, for whoever holds the right
 * „Agentenverzeichnis einsehen“. Every call is recorded in the audit log.
 */
export async function getAgentDirectory(): Promise<AgentDirectoryResponse> {
  return apiRequest(() => apiClient.get<AgentDirectoryResponse>('/v1/agent-directory'))
}

export const AGENT_DIRECTORY_EXPORT_FAILED =
  'Das Agentenverzeichnis konnte nicht exportiert werden.'

/**
 * The directory as a CSV file built by the server; recorded in the audit log like a view. A refusal
 * arrives as a blob too; its German message is read from it.
 */
export async function exportAgentDirectory(): Promise<Blob> {
  try {
    const { data } = await apiClient.get<Blob>('/v1/agent-directory/export', {
      responseType: 'blob',
    })
    return data
  } catch (err) {
    let message: string | null = null
    if (axios.isAxiosError(err) && err.response?.data instanceof Blob) {
      try {
        const parsed: unknown = JSON.parse(await err.response.data.text())
        if (parsed && typeof parsed === 'object' && 'error' in parsed) {
          message = String((parsed as { error: unknown }).error)
        }
      } catch {
        message = null
      }
    }
    throw new Error(message ?? AGENT_DIRECTORY_EXPORT_FAILED, { cause: err })
  }
}
