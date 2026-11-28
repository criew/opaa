// Resolves a dropped DataTransferItemList into files with their path inside the dropped structure,
// uploaded via `folderPath`. Uses `webkitGetAsEntry()`, as only a directory entry's reader reveals
// its files. That call must happen synchronously, before any `await` (the list is only valid during
// the event handler), so `resolveDroppedItems` collects every entry before resolving.

export interface ResolvedDroppedFile {
  file: File
  /** Path inside the dropped structure without the file name ("Protokolle/2026"), "" at top level. */
  relativePath: string
}

export interface ResolveDroppedItemsResult {
  files: ResolvedDroppedFile[]
  /**
   * Entries (files, or whole subtrees under an unreadable directory) that could not be read;
   * counted rather than thrown, so the rest of a large drop still uploads and the caller reports
   * the failures in one message.
   */
  failedCount: number
}

interface FileSystemEntryLike {
  isFile: boolean
  isDirectory: boolean
  name: string
}

interface FileSystemFileEntryLike extends FileSystemEntryLike {
  file(successCallback: (file: File) => void, errorCallback?: (error: unknown) => void): void
}

interface FileSystemDirectoryReaderLike {
  readEntries(
    successCallback: (entries: FileSystemEntryLike[]) => void,
    errorCallback?: (error: unknown) => void,
  ): void
}

interface FileSystemDirectoryEntryLike extends FileSystemEntryLike {
  createReader(): FileSystemDirectoryReaderLike
}

interface DataTransferItemWithEntry {
  kind: string
  webkitGetAsEntry?: () => FileSystemEntryLike | null
  getAsFile: () => File | null
}

/**
 * Resolves every item of a drop's `DataTransferItemList` (see the module header). A single
 * unreadable entry never rejects (see {@link ResolveDroppedItemsResult.failedCount}); callers still
 * `.catch` truly unexpected failures such as `webkitGetAsEntry` throwing.
 */
export async function resolveDroppedItems(
  items: ArrayLike<DataTransferItemWithEntry>,
): Promise<ResolveDroppedItemsResult> {
  const entries: FileSystemEntryLike[] = []
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    if (item.kind !== 'file') continue
    const entry = item.webkitGetAsEntry?.() ?? null
    if (entry) {
      entries.push(entry)
      continue
    }
    // Without an entry (no webkitGetAsEntry support) the item's File is a root-level file.
    const file = item.getAsFile()
    if (file) {
      entries.push(fileEntryFallback(file))
    }
  }

  const files: ResolvedDroppedFile[] = []
  let failedCount = 0
  for (const entry of entries) {
    failedCount += await collectEntry(entry, '', files)
  }
  return { files, failedCount }
}

function fileEntryFallback(file: File): FileSystemFileEntryLike {
  return {
    isFile: true,
    isDirectory: false,
    name: file.name,
    file: (successCallback) => successCallback(file),
  }
}

/**
 * @returns how many entries under (and including) `entry` could not be read; unreadable files or
 *   subdirectories are counted and skipped, so the remaining siblings are still processed.
 */
async function collectEntry(
  entry: FileSystemEntryLike,
  relativePath: string,
  out: ResolvedDroppedFile[],
): Promise<number> {
  if (entry.isFile) {
    try {
      const file = await entryToFile(entry as FileSystemFileEntryLike)
      out.push({ file, relativePath })
      return 0
    } catch {
      return 1
    }
  }
  if (entry.isDirectory) {
    const directoryPath = relativePath ? `${relativePath}/${entry.name}` : entry.name
    let children: FileSystemEntryLike[]
    try {
      children = await readAllEntries((entry as FileSystemDirectoryEntryLike).createReader())
    } catch {
      // An unlistable directory counts its whole subtree as one failure.
      return 1
    }
    let failedCount = 0
    for (const child of children) {
      failedCount += await collectEntry(child, directoryPath, out)
    }
    return failedCount
  }
  return 0
}

function entryToFile(entry: FileSystemFileEntryLike): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject))
}

/**
 * `readEntries` returns one batch at a time (often ~100 entries), so it is called until it answers
 * with an empty array; otherwise large folders lose everything past the first batch.
 */
function readAllEntries(reader: FileSystemDirectoryReaderLike): Promise<FileSystemEntryLike[]> {
  return new Promise((resolve, reject) => {
    const all: FileSystemEntryLike[] = []
    const readBatch = () => {
      reader.readEntries((batch) => {
        if (batch.length === 0) {
          resolve(all)
          return
        }
        all.push(...batch)
        readBatch()
      }, reject)
    }
    readBatch()
  })
}

/**
 * The directory part of a `webkitdirectory` file's `webkitRelativePath` ("Protokolle/2026" for
 * "Protokolle/2026/Januar.pdf"), shaped like `ResolvedDroppedFile.relativePath`; "" without one.
 */
export function directoryPathFromWebkitRelativePath(webkitRelativePath: string): string {
  const lastSlash = webkitRelativePath.lastIndexOf('/')
  return lastSlash === -1 ? '' : webkitRelativePath.slice(0, lastSlash)
}

// Folder selections and drops are not filtered by format (`accept` is not enforced for
// `webkitdirectory`). Well-known OS metadata files are dropped silently; every other unsupported
// format is counted and reported in one collective message.
const SYSTEM_FILE_NAMES = new Set(['thumbs.db', '.ds_store', 'desktop.ini'])

/** Whether `fileName` is a well-known OS/desktop metadata file - see the constant above. */
export function isSystemFile(fileName: string): boolean {
  return SYSTEM_FILE_NAMES.has(fileName.toLowerCase())
}

/**
 * Splits `entries` into those matching `acceptedExtensions` (the comma-separated `accept` shape)
 * and a count of skipped ones; system files (`isSystemFile`) are dropped and counted in neither.
 */
export function filterAcceptedFiles<T extends { file: File }>(
  entries: T[],
  acceptedExtensions: string,
): { accepted: T[]; skippedCount: number } {
  const extensions = acceptedExtensions
    .split(',')
    .map((extension) => extension.trim().toLowerCase())
    .filter((extension) => extension.length > 0)
  const accepted: T[] = []
  let skippedCount = 0
  for (const entry of entries) {
    const lowerCasedName = entry.file.name.toLowerCase()
    if (isSystemFile(lowerCasedName)) {
      continue
    }
    if (extensions.some((extension) => lowerCasedName.endsWith(extension))) {
      accepted.push(entry)
    } else {
      skippedCount += 1
    }
  }
  return { accepted, skippedCount }
}
