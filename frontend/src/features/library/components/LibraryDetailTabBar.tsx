import { useEffect } from 'react'
import { Link as RouterLink } from 'react-router'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import type { LibraryDetailTab } from './libraryDetailAccess'
import { fontSize } from '@/shared/theme/tokens'

interface LibraryDetailTabBarProps {
  activeTab: LibraryDetailTab
  tabs: Array<{ value: LibraryDetailTab; label: string }>
  /** The search of the page with `tab` active, other URL state kept. */
  tabSearch: (tab: LibraryDetailTab) => string
}

/** The areas of the library detail page as tabs. */
export default function LibraryDetailTabBar({
  activeTab,
  tabs,
  tabSearch,
}: LibraryDetailTabBarProps) {
  // Keeps the chosen tab in sight on a narrow bar, scrolled to a tab's start so no tab is half
  // under the arrow.
  useEffect(() => {
    const reveal = () => {
      const active = document.getElementById(`library-tab-${activeTab}`)
      const scroller = active?.closest<HTMLElement>('.MuiTabs-scroller')
      if (!active || !scroller) return
      const tabs = [...scroller.querySelectorAll<HTMLElement>('[role="tab"]')]
      const end = active.offsetLeft + active.offsetWidth
      const start = tabs.find((tab) => end - tab.offsetLeft <= scroller.clientWidth) ?? active
      scroller.scrollLeft = start.offsetLeft
    }
    // The bar scrolls itself to the selected tab whenever tabs are measured anew; shortly after
    // that a scroll end snaps to a tab's edge, later user scrolls stay as they are.
    const scroller = document
      .getElementById(`library-tab-${activeTab}`)
      ?.closest<HTMLElement>('.MuiTabs-scroller')
    let settle = 0
    const arm = () => {
      reveal()
      scroller?.addEventListener('scrollend', reveal)
      window.clearTimeout(settle)
      settle = window.setTimeout(() => scroller?.removeEventListener('scrollend', reveal), 1500)
    }
    const frame = requestAnimationFrame(() => requestAnimationFrame(arm))
    const list = scroller?.querySelector('[role="tablist"]')
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => arm())
    if (list) observer?.observe(list)
    window.addEventListener('resize', arm)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(settle)
      observer?.disconnect()
      scroller?.removeEventListener('scrollend', reveal)
      window.removeEventListener('resize', arm)
    }
  }, [activeTab])
  return (
    <>
      {/* Every tab links to the same page with another `?tab=`, so middle click and bookmarks
         work. */}
      <Tabs
        value={activeTab}
        aria-label="Bereiche dieser Bibliothek"
        variant="scrollable"
        // Below 600 px arrows show and lead to further tabs.
        scrollButtons="auto"
        allowScrollButtonsMobile
        sx={{
          '& .MuiTabs-scrollButtons.Mui-disabled': { opacity: 0.3 },
          '& .MuiTabs-scrollButtons': { width: 28 },
          // Room after the last tab, so the bar can start at any tab's edge below 600 px.
          '& .MuiTabs-list::after': {
            content: '""',
            flex: 'none',
            width: { xs: 120, sm: 0 },
          },
          borderBottom: 1,
          borderColor: 'divider',
          mb: 4,
          minHeight: 42,
          '& .MuiTab-root': {
            textTransform: 'none',
            fontSize: fontSize.text,
            fontWeight: 500,
            minHeight: 42,
            px: 2,
          },
        }}
      >
        {tabs.map((entry) => (
          <Tab
            key={entry.value}
            label={entry.label}
            value={entry.value}
            component={RouterLink}
            to={{ search: tabSearch(entry.value) }}
            // Tabs are states of one page: leaving takes one „Zurück", not one per tab.
            replace
            id={`library-tab-${entry.value}`}
            aria-controls={`library-tabpanel-${entry.value}`}
          />
        ))}
      </Tabs>
    </>
  )
}
