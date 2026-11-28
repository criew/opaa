import { useEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { useDocumentStore } from '../stores/documentStore'

/**
 * The document list's search field: its value and the debounced (300 ms) load of the first page.
 * A pending debounce is dropped on clearSearch, library change and unmount.
 */
export function useDocumentSearch(
  libraryId: string,
  setSelectedDocumentIds: Dispatch<SetStateAction<string[]>>,
) {
  const loadDocuments = useDocumentStore((s) => s.loadDocuments)
  const [searchInput, setSearchInput] = useState('')
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    return () => {
      // A pending debounce would otherwise fire for the previous library.
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    }
  }, [libraryId])

  function clearSearch() {
    setSearchInput('')
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
  }

  // A folder, search or page change drops the selection, so a Sammelaktion never acts on hidden
  // documents.
  function handleSearchChange(value: string) {
    setSearchInput(value)
    setSelectedDocumentIds([])
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    searchDebounceRef.current = setTimeout(() => {
      void loadDocuments(libraryId, { page: 0, q: value })
    }, 300)
  }

  return { searchInput, clearSearch, handleSearchChange }
}
