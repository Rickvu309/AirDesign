import { createRequire } from "node:module"
import { expect } from "@playwright/test"

const { deckViewCopy } = createRequire(import.meta.url)("../../../../../apps/web/src/copy/deck-view-copy.ts")

export async function outdatedView({ page, deck, slide, origin, deploy, edit, seenBy, unfaulted, capture, note }) {
  await page.locator("#view").evaluate((frame) => frame.remove())
  await page.evaluate(() => window.frameView("outdated"))
  const following = page.frameLocator("#outdated")
  const painted = following.locator(`[data-view-slide="${slide}"]`)
  await unfaulted(expect(painted).toBeVisible({ timeout: 30_000 }))
  await expect.poll(async () => (await seenBy("outdated")).pending.length).toBe(1)
  deploy()
  await edit(`update({ target: ${JSON.stringify(slide)}, name: "After the deploy" })`)
  const pill = following.locator("[data-view-outdated]")
  await unfaulted(expect(pill).toContainText(deckViewCopy.outdated))
  await expect(painted).toBeVisible()
  await capture("chat-view-outdated")
  await pill.getByRole("link", { name: deckViewCopy.openInAirDesign }).click()
  await expect.poll(async () => (await seenBy("outdated")).opened).toEqual([`${origin}/s/${deck}`])
  await page.locator("#outdated").evaluate((frame) => frame.remove())

  await page.evaluate(() => window.frameView("refused"))
  const refused = page.frameLocator("#refused")
  await unfaulted(expect(refused.getByRole("heading", { name: deckViewCopy.outdated })).toBeVisible())
  await expect(refused.getByRole("button")).toHaveCount(0)
  await capture("chat-view-outdated-refused")
  await refused.getByRole("link", { name: deckViewCopy.openInAirDesign }).click()
  await expect.poll(async () => (await seenBy("refused")).opened).toEqual([`${origin}/s/${deck}`])
  note(
    "Once answers carried a newer deck format, the following view kept its slide and said it is out of date, and a view opened after that said the same; both opened the deck in AirDesign.",
  )
}
