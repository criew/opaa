/** The message of a thrown Error, or the fallback for anything else that was thrown. */
export function errorMessage<T = string>(err: unknown, fallback: T): string | T {
  return err instanceof Error ? err.message : fallback
}
