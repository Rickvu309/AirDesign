import { expect } from "@playwright/test"

async function drive({ page, siteOrigin }) {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.setViewportSize({ width: 1470, height: 923 })
  await page.goto(`${siteOrigin}/`)
  await expect(page.locator("[data-hero] [data-typed]")).not.toBeEmpty()
}

export default { name: "landing-show-playing", design: null, drive }
