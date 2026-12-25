import { expect, type Page } from "@playwright/test"
import { slideViewCopy } from "../../apps/web/src/copy/slide-view-copy.ts"
import { test } from "./api-stack"
import { entry, openGrid, openGroups, viewport } from "./grid-deck"

test.use({ viewport: { width: 1470, height: 923 }, reducedMotion: "reduce" })

const waiting = (page: Page) => page.locator("[data-grid-card] [data-fonts-pending]")

async function holdFrames(page: Page): Promise<() => Promise<void>> {
  const release = await page.evaluateHandle(() => {
    const native = window.requestAnimationFrame.bind(window)
    const held: FrameRequestCallback[] = []
    window.requestAnimationFrame = (frame) => held.push(frame)
    return () => {
      window.requestAnimationFrame = native
      for (const frame of held.splice(0)) native(frame)
    }
  })
  return () => release.evaluate((run) => run())
}

test("Grid view answers with every slide on its own background, takes a pick, then draws the slides", async ({
  page,
  context,
  stack,
}) => {
  await openGroups(page, context, stack, [6, 6])
  await expect(waiting(page)).toHaveCount(0)
  await page.getByRole("button", { name: slideViewCopy.deck.slidesView }).click()
  await expect(viewport(page)).toHaveCount(0)
  const release = await holdFrames(page)
  await openGrid(page)
  await expect(waiting(page)).toHaveCount(12)
  await expect(waiting(page).locator("[data-paint]")).toHaveCount(12)
  await entry(page, 5).click()
  await expect(entry(page, 5)).toHaveAttribute("aria-current", "true")
  await release()
  await expect(waiting(page)).toHaveCount(0)
  await expect(page.locator("[data-grid-card] [data-slide-thumb]:not(:empty)")).toHaveCount(12)
})
