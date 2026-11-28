import type { SettingsDocument, SettingsImportResult } from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

const BASE = '/v1/system/settings'

/** Every setting of the installation, without secrets (system administration only). */
export async function exportSettings(): Promise<SettingsDocument> {
  return apiRequest(() => client.get<SettingsDocument>(`${BASE}/export`))
}

/** What importing `document` would change; changes nothing. */
export async function previewSettingsImport(
  document: SettingsDocument,
): Promise<SettingsImportResult> {
  return apiRequest(() => client.post<SettingsImportResult>(`${BASE}/import/preview`, document))
}

/** Applies `document` in one step: every value or none. */
export async function importSettings(document: SettingsDocument): Promise<SettingsImportResult> {
  return apiRequest(() => client.post<SettingsImportResult>(`${BASE}/import`, document))
}
