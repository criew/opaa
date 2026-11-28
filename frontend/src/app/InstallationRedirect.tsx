import { Navigate, useLocation } from 'react-router'
import { useAuthStore } from '@/shared/session/authStore'
import { INSTALLATION_ROUTE } from '@/shared/routes'

/**
 * While the public configuration reports a pending installation (ADR-0060), every route leads to
 * the assistant. Reads the auth store's configuration, never the installation API (no token
 * there); unknown or unreadable counts as done.
 */
export default function InstallationRedirect() {
  const pending = useAuthStore((s) => s.installationPending)
  const { pathname } = useLocation()

  return pending && pathname !== INSTALLATION_ROUTE ? (
    <Navigate to={INSTALLATION_ROUTE} replace />
  ) : null
}
