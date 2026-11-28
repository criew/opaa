import { formatNumber } from '@/shared/utils/formatDate'

export const BYTES_PER_GB = 1024 * 1024 * 1024

const MIN_LIMIT_BYTES = 1024 * 1024

/** How far a typed limit may lie from a byte value it shows: half the last decimal of the field. */
export const DRAFT_PRECISION_BYTES = Math.ceil(BYTES_PER_GB * 0.0000005)

/**
 * A typed limit in GB (comma or point), matched to one of the `exact` byte values when it is
 * exactly how the field shows it, so non-GB limits survive a round trip. Below 1 MB or beyond the
 * safe integer range is refused.
 */
export function parseLimit(
  draft: string,
  exact: readonly number[] = [],
): { bytes: number; error: string | null } {
  const text = draft.trim()
  const shown = exact.find((bytes) => bytes > 0 && limitDraft(bytes) === text)
  if (shown !== undefined) return { bytes: shown, error: null }
  if (!/^\d+([.,]\d+)?$/.test(text)) {
    return { bytes: 0, error: 'Bitte eine Zahl größer als 0 eingeben.' }
  }
  const gigabytes = Number(text.replace(',', '.'))
  if (gigabytes <= 0) return { bytes: 0, error: 'Bitte eine Zahl größer als 0 eingeben.' }
  const bytes = Math.round(gigabytes * BYTES_PER_GB)
  if (bytes < MIN_LIMIT_BYTES) {
    return { bytes: 0, error: 'Die Grenze muss mindestens 1 MB betragen.' }
  }
  if (!Number.isSafeInteger(bytes)) return { bytes: 0, error: 'Diese Grenze ist zu groß.' }
  return { bytes, error: null }
}

/** A limit in bytes as the field shows it, in GB with a decimal comma. */
export function limitDraft(bytes: number): string {
  return formatNumber(bytes / BYTES_PER_GB, {
    maximumFractionDigits: 6,
    useGrouping: false,
  })
}
