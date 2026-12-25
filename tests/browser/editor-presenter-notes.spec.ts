import { expect } from "@playwright/test"
import { test } from "./api-stack"
import { openEditor, savedNode } from "./editor-deck"

test("presenter notes wrap long text on a wide and the narrowest editor window", async ({ page, context, stack }) => {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new TypeError("full screen is refused"))
  })
  const opened = await openEditor(page, context, stack)
  const text = `Read https://example.com/${"quarterlyreview".repeat(18)}\nThen pause.`
  await page.locator("[data-notes-bar] textarea").fill(text)
  await expect.poll(async () => (await savedNode(stack, opened, opened.slide))?.notes).toMatchObject({ chars: text })
  await page.locator("[data-editor-canvas]").click({ position: { x: 5, y: 5 } })

  const narrowest = { width: 840, height: 844 }
  await page.setViewportSize(narrowest)
  await page.keyboard.press("Shift+F5")
  await expect(page.locator("[data-present-show] [data-present-slide]")).toHaveAttribute("data-present-slide", "1")
  await page.keyboard.press("p")
  const pane = page.locator("[data-present-notes] > div")
  await expect(pane).toBeVisible()
  await expect(page.locator('[data-present-current] [data-present-slide="1"]')).toBeVisible()
  for (const viewport of [narrowest, { width: 1470, height: 923 }]) {
    await page.setViewportSize(viewport)
    await expect
      .poll(() =>
        pane.evaluate((element) => ({
          window: window.innerWidth,
          notes: element.textContent,
          overflow: element.scrollWidth - element.clientWidth,
        })),
      )
      .toEqual({ window: viewport.width, notes: text, overflow: 0 })
  }
})
