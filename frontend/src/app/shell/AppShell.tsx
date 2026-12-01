import { Suspense, useEffect, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import Drawer from '@mui/material/Drawer'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import { NavigationType, Outlet, useLocation, useNavigationType } from 'react-router'
import GlobalRail, { RAIL_WIDTH } from './GlobalRail'
import { isGlobalAreaPath } from '@/shared/layouts/globalArea'
import Sidebar, { SIDEBAR_WIDTH } from './Sidebar'
import MobileHeader from './MobileHeader'
import SkipLink from '@/shared/ui/a11y/SkipLink'
import { MAIN_CONTENT_ID } from '@/shared/ui/a11y/PageHeading'
import { arrivalFocusTarget, keepsFocus } from '@/shared/ui/a11y/routeFocus'
import ConfirmHost from '@/shared/ui/feedback/ConfirmHost'
import NotificationHost from '@/shared/ui/feedback/NotificationHost'
import { useUiStore } from '@/shared/stores/uiStore'
import { useAgentAvailability } from '@/shared/session/agentAvailability'
import { SpaceListContext } from '@/features/asset'
import { loadSpaceList } from './themeSeams'
import PageLoading from './PageLoading'
import ContextTip from './tour/ContextTip'
import QuickTour from './tour/QuickTour'

export default function AppShell() {
  const theme = useTheme()
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'))
  const sidebarOpen = useUiStore((s) => s.sidebarOpen)
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen)
  const { pathname, key: locationKey, state: locationState } = useLocation()
  // The marker stays in its history entry; back/forward to that entry is a page change again.
  const keepFocus = useNavigationType() !== NavigationType.Pop && keepsFocus(locationState)
  const previousPathname = useRef(pathname)
  // Global areas drop the space column; the rail and the area's own light
  // frame carry the navigation there.
  const loadAgentAvailability = useAgentAvailability((s) => s.load)
  // `/agents` counts as the catalog's scope only while the switch is on; subscribing re-renders
  // the frame (and the rail below it) once the answer arrives.
  useAgentAvailability((s) => s.enabled)
  const isGlobalArea = isGlobalAreaPath(pathname)

  // The agents switch is a runtime setting, not a feature flag: asked once per signed-in shell.
  useEffect(() => {
    void loadAgentAvailability()
  }, [loadAgentAvailability])

  // On route change, focus the new page's heading or arrival target; if not rendered yet, park on
  // <main> for PageHeading to pick up. The initial load and KEEP_FOCUS_STATE navigations keep focus.
  useEffect(() => {
    if (previousPathname.current === pathname) return
    previousPathname.current = pathname
    if (keepFocus) return
    const main = document.getElementById(MAIN_CONTENT_ID)
    const target = main && (arrivalFocusTarget(main) ?? main.querySelector<HTMLElement>('h1'))
    ;(target ?? main)?.focus()
  }, [pathname, keepFocus])

  // Every navigation closes the drawer in the render showing its result, so the drawer's focus
  // restore runs before the destination places its focus.
  const [drawerLocationKey, setDrawerLocationKey] = useState(locationKey)
  if ((!sidebarOpen || isDesktop) && drawerLocationKey !== locationKey) {
    setDrawerLocationKey(locationKey)
  }
  const drawerOpen = sidebarOpen && drawerLocationKey === locationKey

  // The store follows: a navigation dismisses the drawer, and so does reaching the desktop width,
  // where no drawer exists - a flag left set there would reopen it on the way back to narrow.
  useEffect(() => {
    setSidebarOpen(false)
  }, [locationKey, isDesktop, setSidebarOpen])

  return (
    <Box sx={{ display: 'flex', height: '100dvh', overflow: 'hidden' }}>
      <SkipLink />
      {isDesktop ? (
        <>
          <GlobalRail />
          {!isGlobalArea && <Sidebar resizable />}
        </>
      ) : (
        <Drawer
          open={drawerOpen}
          onClose={() => setSidebarOpen(false)}
          ModalProps={{ keepMounted: true }}
          // Rail and space column together; on very narrow screens the column gives way
          // (its flexShrink) rather than the drawer covering the whole viewport. In global
          // areas only the rail remains, so the drawer narrows to it.
          slotProps={{
            paper: {
              // The paper is the drawer's dialog; without a name axe reports aria-dialog-name.
              'aria-label': 'Navigation',
              sx: {
                width: isGlobalArea ? RAIL_WIDTH : RAIL_WIDTH + SIDEBAR_WIDTH,
                maxWidth: '92vw',
              },
            },
          }}
        >
          <Box sx={{ display: 'flex', height: '100%', minWidth: 0 }}>
            <GlobalRail />
            {!isGlobalArea && <Sidebar />}
          </Box>
        </Drawer>
      )}

      <Box
        sx={{
          flexGrow: 1,
          display: 'flex',
          flexDirection: 'column',
          height: '100dvh',
          minWidth: 0,
        }}
      >
        <MobileHeader />
        <Box
          component="main"
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          sx={{
            flexGrow: 1,
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            // Containing block for visually hidden live regions, which would otherwise stretch the
            // document into a second scrollbar. 'clip', not 'hidden': main must not become a
            // scroll container that scrollIntoView shifts.
            overflow: 'clip',
            position: 'relative',
            // Focused only programmatically (skip link, route change) - no ring on the region itself.
            '&:focus': { outline: 'none' },
          }}
        >
          <SpaceListContext value={loadSpaceList}>
            <Suspense fallback={<PageLoading />}>
              <Outlet />
            </Suspense>
          </SpaceListContext>
        </Box>
      </Box>

      <NotificationHost />
      <ConfirmHost />
      <QuickTour />
      <ContextTip />
    </Box>
  )
}
