import type { PrivateStorageUsageResponse } from '@/shared/api/types'
import { formatFileSize } from '@/shared/utils/labels'
import { HeaderFigure } from '@/features/asset'

interface LibraryHeaderFiguresProps {
  /** Reach MANAGER and above only; absent otherwise. */
  storageUsedBytes: number | null | undefined
  storageQuotaBytes: number | null | undefined
  /** The private storage of all private libraries, not of this one; `null` where not shown. */
  privateStorage: PrivateStorageUsageResponse | null
}

/** The storage figures in the head of a library; a full quota is the state, not a figure. */
export default function LibraryHeaderFigures({
  storageUsedBytes,
  storageQuotaBytes,
  privateStorage,
}: LibraryHeaderFiguresProps) {
  return (
    <>
      {storageQuotaBytes != null && storageUsedBytes != null && (
        <HeaderFigure>
          <span title="Belegtes Speicherkontingent dieser Bibliothek">
            {storageQuotaBytes > 0
              ? `${formatFileSize(storageUsedBytes)} von ${formatFileSize(storageQuotaBytes)}`
              : `${formatFileSize(storageUsedBytes)} belegt`}
          </span>
        </HeaderFigure>
      )}
      {privateStorage && (
        <HeaderFigure>
          <span
            data-testid="private-storage-figure"
            title="Belegter Speicher aller privaten Bibliotheken"
          >
            {privateStorage.quotaBytes > 0
              ? `${formatFileSize(privateStorage.usedBytes)} von ${formatFileSize(privateStorage.quotaBytes)} privat`
              : `${formatFileSize(privateStorage.usedBytes)} privat`}
          </span>
        </HeaderFigure>
      )}
    </>
  )
}
