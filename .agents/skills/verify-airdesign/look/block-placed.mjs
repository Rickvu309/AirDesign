import { expect } from "@playwright/test"
import { connectOutsideAgent } from "../journeys/aira-panel.mjs"
import { node } from "./doom-deck.mjs"

export async function placeBlock(kit, { format, block, box }) {
  const { page } = kit
  const { cookie } = await kit.signIn()
  const call = await connectOutsideAgent(kit, cookie, "Look agent")
  const made = await call("execute", { script: `createDeck({ format: "${format}" })` })
  expect(made.ok, JSON.stringify(made)).toBe(true)
  const { deck, slides } = made.result ?? made
  const placed = await call("execute", {
    deck,
    script: `remove({ targets: get({ target: "${slides[0]}" }).children })
      insert({ kind: "block", block: "${block}", parent: "${slides[0]}", box: ${JSON.stringify(box)} })`,
  })
  expect(placed.ok, JSON.stringify(placed)).toBe(true)
  await page.goto(`/s/${deck}`)
  await page.locator(`[data-editor-ready="${deck}"]`).waitFor()
  await expect(node(page, placed.result)).toBeVisible({ timeout: 20_000 })
  await expect(page.locator("[data-fonts-pending]")).toHaveCount(0)
  return placed.result
}
