import { createRequire } from "node:module"
import { expect } from "@playwright/test"
import { pickBar } from "../../bin/verify-chat-deck-navigation.mjs"

const { deckViewCopy } = createRequire(import.meta.url)("../../../../../apps/web/src/copy/deck-view-copy.ts")

export async function plainChat({ page, deck, slide, bar, origin, seenBy, unfaulted, note }) {
  await page.evaluate(() => window.frameView("plain", { takesContext: false, modes: ["inline"] }))
  const plain = page.frameLocator("#plain")
  const plainSlide = plain.locator(`[data-view-slide="${slide}"]`)
  await unfaulted(expect(plainSlide).toBeVisible({ timeout: 30_000 }))
  await page.locator("#plain").evaluate((frame) => frame.scrollIntoView({ block: "center" }))
  await plain.getByRole("button", { name: deckViewCopy.useThisView }).click()
  await expect(plain.locator("[data-view-resting]")).toHaveCount(0)
  await pickBar(plainSlide, bar)
  await expect(plain.getByRole("button", { name: deckViewCopy.fullscreen })).toHaveCount(0)
  await plain.getByRole("link", { name: deckViewCopy.openInAirDesign }).click()
  await expect.poll(async () => (await seenBy("plain")).opened).toEqual([`${origin}/s/${deck}`])
  await expect(plain.locator("[data-view-selected]")).toHaveCount(0)
  await expect(plain.locator("[data-slide-notes]")).toHaveCount(0)
  expect((await seenBy("plain")).heard).not.toContain("ui/update-model-context")
  note("In a chat without updateModelContext the same click selected nothing and sent no ui/update-model-context.")
}
