/** Marks the page header, whose own bottom margin is the gap to the first section. */
export const AREA_PAGE_HEADER_MARK = { 'data-area-page-header': '' } as const

/**
 * A section head after other content carries the gap to it (guidelines 4.6), but not as first
 * child or right under the page header. `:where()` keeps single-class weight, so `Stack` spacing
 * wins.
 */
export const SECTION_GAP_SELECTOR = '&:where(:not(:first-child):not([data-area-page-header] + *))'
