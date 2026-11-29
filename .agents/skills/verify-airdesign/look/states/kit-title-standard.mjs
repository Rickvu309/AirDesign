import { expect } from "@playwright/test"
import { connectOutsideAgent } from "../../journeys/aira-panel.mjs"
import { node } from "../doom-deck.mjs"
import { editor } from "../editor-screen.mjs"

async function drive(kit) {
  const { page } = kit
  const { cookie } = await kit.signIn()
  const call = await connectOutsideAgent(kit, cookie, "Look agent")
  const made = await call("execute", { script: 'createDeck({ format: "standard" })' })
  expect(made.ok, JSON.stringify(made)).toBe(true)
  const { deck, slides } = made.result ?? made
  const placed = await call("execute", {
    deck,
    script: `remove({ targets: get({ target: "${slides[0]}" }).children })
      const v = variables({})
      const [title] = copy({ from: "kit/title-block", parent: "${slides[0]}", box: { x: v["layout.margin.side"], y: v["layout.region.title.y"] } })
      copy({ from: "kit/source-line", parent: "${slides[0]}", box: { x: v["layout.margin.side"], y: v["layout.region.source.y"] } })
      title`,
  })
  expect(placed.ok, JSON.stringify(placed)).toBe(true)
  await page.goto(`/s/${deck}`)
  await page.locator(`[data-editor-ready="${deck}"]`).waitFor()
  await expect(node(page, placed.result)).toBeVisible({ timeout: 20_000 })
  await expect(page.locator("[data-fonts-pending]")).toHaveCount(0)
  const spot = await node(page, placed.result).boundingBox()
  await page.mouse.click(spot.x + 40, spot.y + spot.height / 2)
  await expect(page.locator(`[data-selection-outline="${placed.result}"]`)).toBeAttached()
}

export default { name: "kit-title-standard", design: editor, drive }
