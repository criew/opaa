import type {
  AssetOwnerType,
  AssetResponsibilityResponse,
  ResponsibleUnitRequest,
  DocumentTemplateResponse,
  DocumentTemplateSettingsResponse,
  DocumentTemplateUpdateRequest,
} from '@/shared/api/types'
import { apiClient, apiRequest } from '@/shared/api/api'

/**
 * The document template endpoints. Rights, derivation and space association of a template go
 * through the asset-shell functions with `assetType = 'DOCUMENT_TEMPLATE'`.
 */
export async function getDocumentTemplate(id: string): Promise<DocumentTemplateResponse> {
  return apiRequest(() => apiClient.get<DocumentTemplateResponse>(`/v1/document-templates/${id}`))
}

export interface DocumentTemplateCreation {
  file: File
  name: string
  description: string | null
  ownerType: AssetOwnerType
  ownerId: string | null
  responsible: ResponsibleUnitRequest | null
}

export async function createDocumentTemplate(
  creation: DocumentTemplateCreation,
): Promise<DocumentTemplateResponse> {
  const form = new FormData()
  form.append('file', creation.file)
  form.append('name', creation.name)
  if (creation.description) form.append('description', creation.description)
  form.append('ownerType', creation.ownerType)
  if (creation.ownerId) form.append('ownerId', creation.ownerId)
  if (creation.responsible?.groupId) form.append('responsibleGroupId', creation.responsible.groupId)
  if (creation.responsible?.function) {
    form.append('responsibleFunction', creation.responsible.function)
  }
  return apiRequest(() => apiClient.post<DocumentTemplateResponse>('/v1/document-templates', form))
}

export async function updateDocumentTemplate(
  id: string,
  request: DocumentTemplateUpdateRequest,
): Promise<DocumentTemplateResponse> {
  return apiRequest(() =>
    apiClient.put<DocumentTemplateResponse>(`/v1/document-templates/${id}`, request),
  )
}

export async function replaceDocumentTemplateFile(
  id: string,
  file: File,
): Promise<DocumentTemplateResponse> {
  const form = new FormData()
  form.append('file', file)
  return apiRequest(() =>
    apiClient.put<DocumentTemplateResponse>(`/v1/document-templates/${id}/file`, form),
  )
}

export async function deleteDocumentTemplate(id: string): Promise<void> {
  await apiRequest(() => apiClient.delete(`/v1/document-templates/${id}`))
}

/** The file as uploaded, for the download button. */
export async function downloadDocumentTemplateFile(id: string): Promise<Blob> {
  return apiRequest(() =>
    apiClient.get<Blob>(`/v1/document-templates/${id}/file`, {
      responseType: 'blob',
    }),
  )
}

export async function getDocumentTemplateSettings(): Promise<DocumentTemplateSettingsResponse> {
  return apiRequest(() =>
    apiClient.get<DocumentTemplateSettingsResponse>('/v1/system/document-templates'),
  )
}

export async function updateDocumentTemplateSettings(
  enabled: boolean,
): Promise<DocumentTemplateSettingsResponse> {
  return apiRequest(() =>
    apiClient.put<DocumentTemplateSettingsResponse>('/v1/system/document-templates', { enabled }),
  )
}

/** Locks the template with a reason (system administration only). */
export async function lockDocumentTemplate(
  id: string,
  reason: string,
): Promise<AssetResponsibilityResponse> {
  return apiRequest(() =>
    apiClient.put<AssetResponsibilityResponse>(`/v1/document-templates/${id}/lock`, { reason }),
  )
}

/** Lifts the lock of the template (system administration only). */
export async function unlockDocumentTemplate(id: string): Promise<AssetResponsibilityResponse> {
  return apiRequest(() =>
    apiClient.delete<AssetResponsibilityResponse>(`/v1/document-templates/${id}/lock`),
  )
}
