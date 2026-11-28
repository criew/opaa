import type {
  MailSendResultResponse,
  MailSettingsResponse,
  MailSettingsUpdateRequest,
  MailTemplatePreviewRequest,
  MailTemplatePreviewResponse,
  MailTemplateResponse,
  MailTemplateSummaryResponse,
  MailTemplateUpdateRequest,
} from '@/shared/api/types'
import { apiClient as client, apiRequest } from '@/shared/api/api'

// mail (ADR-0033, Entscheidung 10) - SYSTEM_ADMIN only. The SMTP password never
// travels back: a response carries the mask "***", and sending that mask again means
// "unverändert". Both test endpoints answer 200 with the outcome in the body, never an error.
export async function getMailSettings(): Promise<MailSettingsResponse> {
  return apiRequest(() => client.get<MailSettingsResponse>('/v1/system/mail-settings'))
}

export async function updateMailSettings(
  request: MailSettingsUpdateRequest,
): Promise<MailSettingsResponse> {
  return apiRequest(() => client.put<MailSettingsResponse>('/v1/system/mail-settings', request))
}

export async function sendMailSettingsTest(): Promise<MailSendResultResponse> {
  return apiRequest(() => client.post<MailSendResultResponse>('/v1/system/mail-settings/test'))
}

export async function getMailTemplates(): Promise<MailTemplateSummaryResponse[]> {
  return apiRequest(() => client.get<MailTemplateSummaryResponse[]>('/v1/system/mail-templates'))
}

export async function getMailTemplate(templateKey: string): Promise<MailTemplateResponse> {
  return apiRequest(() =>
    client.get<MailTemplateResponse>(`/v1/system/mail-templates/${templateKey}`),
  )
}

export async function updateMailTemplate(
  templateKey: string,
  request: MailTemplateUpdateRequest,
): Promise<MailTemplateResponse> {
  return apiRequest(() =>
    client.put<MailTemplateResponse>(`/v1/system/mail-templates/${templateKey}`, request),
  )
}

export async function resetMailTemplate(templateKey: string): Promise<MailTemplateResponse> {
  return apiRequest(() =>
    client.delete<MailTemplateResponse>(`/v1/system/mail-templates/${templateKey}`),
  )
}

export async function previewMailTemplate(
  templateKey: string,
  request: MailTemplatePreviewRequest,
): Promise<MailTemplatePreviewResponse> {
  return apiRequest(() =>
    client.post<MailTemplatePreviewResponse>(
      `/v1/system/mail-templates/${templateKey}/preview`,
      request,
    ),
  )
}

export async function sendMailTemplateTest(templateKey: string): Promise<MailSendResultResponse> {
  return apiRequest(() =>
    client.post<MailSendResultResponse>(`/v1/system/mail-templates/${templateKey}/test`),
  )
}
