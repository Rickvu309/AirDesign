import { createRequire } from "node:module"
import { expect } from "@playwright/test"

const { deckViewCopy } = createRequire(import.meta.url)("../../../../../apps/web/src/copy/deck-view-copy.ts")

export async function selectionRead({ page, view, deck, slide, layer, relayed, note, agent }) {
  const call = async (name, args) => (await agent("tools/call", { name, arguments: args })).result.structuredContent
  const held = () =>
    relayed.filter(
      (relay) => relay.name === "airdesign_view_since" && relay.answered === undefined && !relay.endedByHost,
    )
  const openTab = async () => (await call("airdesign_get_app_state", {})).openDeck
  await page.evaluate(() => window.frameView("idle"))
  await expect(page.frameLocator("#idle").locator(`[data-deck-view-ready="${deck}"]`)).toBeVisible({ timeout: 30_000 })
  await page.locator("#view").evaluate((frame) => frame.scrollIntoView({ block: "center" }))
  await view.getByRole("button", { name: deckViewCopy.useThisView }).click()
  await expect(page.frameLocator("#idle").locator("[data-view-resting]")).toBeVisible()
  await expect.poll(() => held().length, { message: "only the copy the person uses waits for edits" }).toBe(1)
  const chosen = { deck, selection: { slide, ids: [layer] } }
  return {
    chosen: async () => {
      await expect(view.locator(`[data-view-selected="${layer}"]`)).toBeVisible()
      await expect.poll(openTab).toMatchObject(chosen)
      const { rev } = await call("airdesign_execute", {
        deck,
        script: `update({ target: ${JSON.stringify(slide)}, name: "Growth" })`,
      })
      await expect
        .poll(() => held().filter((relay) => relay.rev === rev).length, {
          message: "the copy in use waits again after the edit",
        })
        .toBe(1)
      expect(await openTab()).toMatchObject(chosen)
      await page.evaluate(() => window.tearDown("idle"))
      await page.evaluate(() => document.getElementById("idle").remove())
      note(
        `airdesign_get_app_state named layer ${layer} on slide ${slide}, and still did after an edit made this view wait again beside a paused copy.`,
      )
    },
    cleared: async () => {
      await expect.poll(openTab).toMatchObject({ deck, selection: { ids: [] } })
      note("Clearing the selection cleared it in airdesign_get_app_state.")
    },
  }
}
