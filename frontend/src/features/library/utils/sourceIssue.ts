/**
 * Why a source form's values may not be sent; `field` names the form value (`sourceUrl`,
 * `scopes.0.bucket`) to show it at, without one the form as a whole.
 */
export interface SourceIssue {
  message: string
  field?: string
}

export function issueAt(field: string, message: string): SourceIssue {
  return { message, field }
}

export function formIssue(message: string): SourceIssue {
  return { message }
}

export function messageOf(issue: SourceIssue | null): string | null {
  return issue?.message ?? null
}
