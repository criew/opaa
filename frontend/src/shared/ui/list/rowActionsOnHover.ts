/**
 * The quiet „⋯“ of a dense list row (guidelines 5.13): shown on hover, on keyboard focus within the
 * row and while its menu is open; always shown where the device cannot hover. It stays in the tab
 * order throughout, only its opacity changes.
 */
export function rowActionsOnHoverSx(menuOpen: boolean) {
  return {
    '& .MuiListItemSecondaryAction-root': {
      opacity: menuOpen ? 1 : 0,
      transition: 'opacity 120ms',
    },
    '&:hover .MuiListItemSecondaryAction-root, &:focus-within .MuiListItemSecondaryAction-root': {
      opacity: 1,
    },
    '@media (hover: none)': { '& .MuiListItemSecondaryAction-root': { opacity: 1 } },
  } as const
}
