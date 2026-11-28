import { apiFieldErrors } from '@/shared/api/apiErrorDetails'

/** The field errors of a 400, by the field name after the role prefix (`rerank.baseUrl`). */
export function fieldErrorsOf(err: unknown): Record<string, string> {
  const result: Record<string, string> = {}
  for (const error of apiFieldErrors(err)) {
    const field = error.field.substring(error.field.indexOf('.') + 1)
    result[field] ??= error.message
  }
  return result
}
