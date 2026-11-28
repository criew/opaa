import type {
  ConnectionLifecycleSettingKey,
  ConnectionLifecycleSettingResponse,
  ConnectionLifecycleSettingsResponse,
} from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

const SETTINGS = '/v1/admin/connection-lifecycle-settings'

/** The thresholds and periods of the connections (system administration only). */
export async function getConnectionLifecycleSettings(): Promise<ConnectionLifecycleSettingsResponse> {
  return apiRequest(() => client.get<ConnectionLifecycleSettingsResponse>(SETTINGS))
}

/** Sets one setting; `null` returns it to the factory default. */
export async function updateConnectionLifecycleSetting(
  setting: ConnectionLifecycleSettingKey,
  value: number | null,
): Promise<ConnectionLifecycleSettingResponse> {
  return apiRequest(() =>
    client.put<ConnectionLifecycleSettingResponse>(`${SETTINGS}/${setting}`, { value }),
  )
}
