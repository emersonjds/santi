import {
  type Browser,
  type BrowserContext,
  test as base,
} from '@playwright/test'

export * from '@playwright/test'

/** A navigation mid-request disposes the fetched response; the page that asked is gone, so nothing waits for it. */
const PAGE_LEFT =
  /response has been disposed|Target page, context or browser has been closed/

/** Specs about other flows start with the welcome tour (SAN-230) already seen; tour.spec.ts covers it. */
const skipTour = (context: BrowserContext) =>
  context.route(
    /\/api\/(me|auth\/[a-z-]+|password-resets\/[^/]+)$/,
    async (route) => {
      try {
        const response = await route.fetch()
        const user = response.ok()
          ? await response.json().catch(() => null)
          : null
        if (user?.tour_seen_at !== null)
          return await route.fulfill({ response })
        await route.fulfill({
          response,
          json: { ...user, tour_seen_at: '2026-01-01T00:00:00Z' },
        })
      } catch (error) {
        if (!(error instanceof Error && PAGE_LEFT.test(error.message)))
          throw error
      }
    }
  )

/** A second person's browser, e.g. a teammate opening an invite. */
export const newPage = async (browser: Browser) => {
  const context = await browser.newContext()
  await skipTour(context)
  return context.newPage()
}

export const test = base.extend({
  context: async ({ context }, provide) => {
    await skipTour(context)
    await provide(context)
  },
})
