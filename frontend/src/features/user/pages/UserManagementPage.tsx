import { useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined'
import CreateButton from '@/shared/ui/CreateButton'
import type { AccountResponse, LocalUserResponse } from '@/shared/api/types'
import { useAuthStore } from '@/shared/session/authStore'
import { notify } from '@/shared/stores/notificationStore'
import { useUserAdminStore } from '../stores/userAdminStore'
import PageHeading from '@/shared/ui/a11y/PageHeading'
import AreaPageCount from '@/shared/ui/AreaPageCount'
import AreaPageHeader from '@/shared/ui/AreaPageHeader'
import AreaTabs from '@/shared/ui/AreaTabs'
import AccountFilterBar from '../components/AccountFilterBar'
import AccountList from '../components/AccountList'
import LocalAuthSettingsCard from '../components/LocalAuthSettingsCard'
import LocalUserReviewHint from '../components/LocalUserReviewHint'
import RoleChangeDialog from '../components/RoleChangeDialog'
import UserFormDialog from '../components/UserFormDialog'
import SetupLinkDialog, { type SetupLinkHandover } from '../components/SetupLinkDialog'
import HandoverDialog, { type HandoverTarget } from '../components/HandoverDialog'
import HandoverLinkDialog from '../components/HandoverLinkDialog'
import { contentWidth } from '@/shared/theme/tokens'
import GeneratedPasswordDialog, {
  type GeneratedPassword,
} from '../components/GeneratedPasswordDialog'
import { ROLE_CHANGE_RETURNED_HINT } from '../components/localUserLabels'
import { useProviderReturn } from '@/shared/session/useRecentLoginGate'

export type UserManagementTab = 'accounts' | 'settings'

function isUserManagementTab(value: string | undefined): value is UserManagementTab {
  return value === 'accounts' || value === 'settings'
}

const tabs: Array<{ value: UserManagementTab; label: string }> = [
  { value: 'accounts', label: 'Konten' },
  { value: 'settings', label: 'Einstellungen' },
]

/** The prefill used while the settings are still loading; the server's own value replaces it. */
const FALLBACK_EXPIRY_DAYS = 365

/**
 * The „Konten" area: requirement hint, search and filters, the list of all accounts with their
 * origin, and the action dialogs. No evaluation path: no activity, no export, at most 50 per page.
 */
function AccountsSection({ currentUserId }: { currentUserId: string | null }) {
  const summary = useUserAdminStore((s) => s.summary)
  const settings = useUserAdminStore((s) => s.settings)
  const loadAccounts = useUserAdminStore((s) => s.loadAccounts)
  const loadSummary = useUserAdminStore((s) => s.loadSummary)
  const loadSettings = useUserAdminStore((s) => s.loadSettings)
  const setFilters = useUserAdminStore((s) => s.setFilters)
  const total = useUserAdminStore((s) => s.total)
  const overallTotal = useUserAdminStore((s) => s.overallTotal)

  // `opening` is the dialog's key: every opening mounts a fresh dialog with a fresh draft.
  const [form, setForm] = useState<{
    open: boolean
    user?: LocalUserResponse
    opening: number
  }>({ open: false, opening: 0 })
  const [handover, setHandover] = useState<SetupLinkHandover | null>(null)
  const [generated, setGenerated] = useState<GeneratedPassword | null>(null)
  const [roleChange, setRoleChange] = useState<AccountResponse | null>(null)
  const [handoverTarget, setHandoverTarget] = useState<HandoverTarget | null>(null)
  const [handoverLink, setHandoverLink] = useState<{
    user: LocalUserResponse
    url: string
  } | null>(null)

  // Back from a provider sign-in the asking dialog is gone, so the change is made again; taken here
  // so no other page claims the return (useRecentLoginGate).
  useProviderReturn(ROLE_CHANGE_RETURNED_HINT)

  useEffect(() => {
    void loadAccounts()
    void loadSummary()
    // The create dialog prefills the expiry from the settings, needed before the first opening.
    void loadSettings()
  }, [loadAccounts, loadSummary, loadSettings])

  return (
    <>
      <CreateButton onClick={() => setForm((f) => ({ open: true, opening: f.opening + 1 }))}>
        Konto anlegen
      </CreateButton>
      {/* Flush with the table, the hint about the requirement – only if there is one. */}
      <Box sx={{ minWidth: 0, mb: 1.5, '&:empty': { display: 'none' } }}>
        <LocalUserReviewHint
          summary={summary}
          // The jump resets every other filter, as the hint counts across all local accounts.
          onShowWithoutExpiry={() =>
            void setFilters({
              review: 'WITHOUT_EXPIRY',
              status: null,
              role: null,
              query: '',
              providerType: 'LOCAL',
              providerId: null,
            })
          }
          onShowInvited={() =>
            void setFilters({
              status: 'INVITED',
              review: 'ALL',
              role: null,
              query: '',
              providerType: 'LOCAL',
              providerId: null,
            })
          }
        />
      </Box>
      <AccountFilterBar />
      {overallTotal !== null && (
        <AreaPageCount total={overallTotal} filtered={total} unit={['Konto', 'Konten']} />
      )}
      <AccountList
        currentUserId={currentUserId}
        createAction={
          <CreateButton
            placement="empty"
            onClick={() => setForm((f) => ({ open: true, opening: f.opening + 1 }))}
          >
            Konto anlegen
          </CreateButton>
        }
        onEdit={(user) => setForm((f) => ({ open: true, user, opening: f.opening + 1 }))}
        onSetupLink={setHandover}
        onGeneratedPassword={(user, password) =>
          setGenerated({
            displayName: user.displayName,
            email: user.email,
            password,
          })
        }
        onHandover={(user) => setHandoverTarget({ user })}
        onChangeRole={setRoleChange}
      />

      <UserFormDialog
        key={form.opening}
        open={form.open}
        user={form.user}
        isSelf={form.user?.id === currentUserId}
        defaultExpiryDays={settings?.defaultExpiryDays ?? FALLBACK_EXPIRY_DAYS}
        onClose={() => setForm((f) => ({ ...f, open: false }))}
        onCreated={(created) => {
          setForm((f) => ({ ...f, open: false }))
          if (created.initialPassword) {
            setGenerated({
              displayName: created.user.displayName,
              email: created.user.email,
              password: created.initialPassword,
            })
          } else if (created.setupUrl) {
            setHandover({
              user: created.user,
              url: created.setupUrl,
              deliveryPath: created.deliveryPath,
              kind: 'INVITE',
            })
          } else {
            notify(`Die Einladung wurde an ${created.user.email} versendet.`, 'success')
          }
        }}
        onUpdated={(updated) => {
          setForm((f) => ({ ...f, open: false }))
          notify(`„${updated.displayName}“ wurde gespeichert.`, 'success')
        }}
      />
      <SetupLinkDialog handover={handover} onClose={() => setHandover(null)} />
      {/* `key` as for the UserFormDialog: provider choice and reason belong to one account. */}
      <HandoverDialog
        key={`handover-${handoverTarget?.user.id ?? 'none'}`}
        target={handoverTarget}
        onClose={() => setHandoverTarget(null)}
        onLinkDisplayed={(user, url) => setHandoverLink({ user, url })}
      />
      <HandoverLinkDialog handover={handoverLink} onClose={() => setHandoverLink(null)} />
      <GeneratedPasswordDialog generated={generated} onClose={() => setGenerated(null)} />
      {/* `key` as above: MUI keeps the component mounted on close, so the last chosen role would
         carry over into the next account. */}
      <RoleChangeDialog
        key={roleChange?.id ?? 'none'}
        account={roleChange}
        onClose={() => setRoleChange(null)}
      />
    </>
  )
}

/**
 * The user management (ADR-0033 E. 4 and 11) in two routed areas: „Konten" lists every local and
 * provider account with origin and actions; „Einstellungen" holds the switches and rules of the
 * local login.
 */
export default function UserManagementPage() {
  const isSystemAdmin = useAuthStore((s) => s.user?.systemRole === 'SYSTEM_ADMIN')
  const currentUserId = useAuthStore((s) => s.user?.id ?? null)
  const { tab } = useParams()

  // A typo in the path is not silently reinterpreted: the address bar says what is shown.
  if (!isUserManagementTab(tab)) {
    return <Navigate to="/admin/users/accounts" replace />
  }
  const activeTab: UserManagementTab = tab

  if (!isSystemAdmin) {
    return (
      <Box sx={{ flexGrow: 1, p: { xs: 2.5, md: 5 }, maxWidth: contentWidth.form }}>
        <PageHeading title="Benutzer" gutterBottom />
        <Alert severity="info">
          Die Benutzerverwaltung wird von der Systemverwaltung gepflegt. Für Ihr Konto ist diese
          Seite nicht freigegeben.
        </Alert>
      </Box>
    )
  }

  return (
    <Box sx={{ flexGrow: 1, p: { xs: 2.5, md: 5 }, overflowY: 'auto' }}>
      <Box sx={{ maxWidth: contentWidth.list }}>
        <AreaPageHeader
          icon={BadgeOutlinedIcon}
          title="Benutzer"
          description="Alle Konten, die sich bei opaa anmelden können. Lokale Konten pflegen Sie hier, bei Konten eines Identitätsanbieters nur die Rolle."
        />

        <AreaTabs
          tabs={tabs}
          value={activeTab}
          href={(value) => `/admin/users/${value}`}
          label="Bereiche der Benutzerverwaltung"
          idPrefix="users"
        >
          {(value) =>
            value === 'accounts' ? (
              <AccountsSection currentUserId={currentUserId} />
            ) : (
              <LocalAuthSettingsCard />
            )
          }
        </AreaTabs>
      </Box>
    </Box>
  )
}
