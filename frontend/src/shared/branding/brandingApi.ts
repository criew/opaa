import type { BrandingResponse, BrandingUpdateRequest } from '../api/types'
import { apiClient as client, apiRequest, normalizeError } from '../api/api'

// Branding reads need no authentication (the sign-in page shows it, BrandingController); writes
// go through the SYSTEM_ADMIN-only /v1/system paths below.
export async function getBranding(): Promise<BrandingResponse> {
  return apiRequest(() => client.get<BrandingResponse>('/v1/branding'))
}

export async function updateBranding(request: BrandingUpdateRequest): Promise<BrandingResponse> {
  return apiRequest(() => client.put<BrandingResponse>('/v1/system/branding', request))
}

/** The three image slots of the branding settings, by their path segment. */
export type BrandingImageSlot = 'logo' | 'login-logo' | 'login-background'

export async function uploadBrandingImage(
  slot: BrandingImageSlot,
  file: File,
): Promise<BrandingResponse> {
  try {
    const formData = new FormData()
    formData.append('file', file)
    const { data } = await client.put<BrandingResponse>(`/v1/system/branding/${slot}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  } catch (err) {
    // 'upload' so an oversized image turned away by the reverse proxy's own bare HTML 413 still
    // produces a German message rather than "HTTP 413: ..." - same reasoning as uploadDocument.
    normalizeError(err, 'upload')
  }
}

export async function deleteBrandingImage(slot: BrandingImageSlot): Promise<BrandingResponse> {
  return apiRequest(() => client.delete<BrandingResponse>(`/v1/system/branding/${slot}`))
}
