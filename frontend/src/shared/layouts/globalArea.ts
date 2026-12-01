import { catalogScopePrefixes } from '../assetTypes'

/**
 * Route prefixes rendered in the global frame without the space column (AppShell). Each must
 * match a GlobalAreaLayout route in App.tsx and vice versa; catalog and asset-type pages come from
 * the type registry.
 */
const OTHER_GLOBAL_AREA_PREFIXES = ['/admin', '/agent-directory', '/settings', '/revision']

export function isGlobalAreaPath(pathname: string): boolean {
  // React Router matches routes tolerant of trailing slashes ("/catalog/" renders the
  // catalog), so the comparison must be equally tolerant - otherwise a typed "/catalog/"
  // brings the space column back next to it.
  const path = pathname.replace(/\/+$/, '') || '/'
  return [...OTHER_GLOBAL_AREA_PREFIXES, ...catalogScopePrefixes()].some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  )
}
