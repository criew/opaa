import { http, HttpResponse } from 'msw'
import { mockAuthConfig, mockTips, setMockTips } from '@/shared/mocks/authFixtures'
import type { Tip } from '@/shared/session/types'

/** Like the backend, the routes of the tips exist only while the quick tour is switched on. */
const switchedOff = () => mockAuthConfig.features?.quickTour === false

/**
 * PUT /api/v1/me/tips, PUT and DELETE /api/v1/me/tips/seen: idempotent 204s that the next
 * GET /api/v1/auth/me reflects.
 */
export const tipsHandlers = [
  http.put('/api/v1/me/tips', async ({ request }) => {
    if (switchedOff()) return new HttpResponse(null, { status: 404 })
    const { enabled } = (await request.json()) as { enabled: boolean }
    setMockTips({ ...mockTips, enabled })
    return new HttpResponse(null, { status: 204 })
  }),
  http.put('/api/v1/me/tips/seen', async ({ request }) => {
    if (switchedOff()) return new HttpResponse(null, { status: 404 })
    const { tip } = (await request.json()) as { tip: Tip }
    if (!mockTips.seen.includes(tip)) setMockTips({ ...mockTips, seen: [...mockTips.seen, tip] })
    return new HttpResponse(null, { status: 204 })
  }),
  http.delete('/api/v1/me/tips/seen', () => {
    if (switchedOff()) return new HttpResponse(null, { status: 404 })
    setMockTips({ ...mockTips, seen: [] })
    return new HttpResponse(null, { status: 204 })
  }),
]
