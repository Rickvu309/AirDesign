import { expect } from "@playwright/test"
import { connectOutsideAgent } from "../../journeys/aira-panel.mjs"
import { node } from "../doom-deck.mjs"
import { editor } from "../editor-screen.mjs"

async function drive(kit) {
  const { page } = kit
  const { cookie } = await kit.signIn()
  const call = await connectOutsideAgent(kit, cookie, "Look agent")
  const made = await call("execute", { script: 'createDeck({ name: "FY26 revenue", format: "standard" })' })
  expect(made.ok, JSON.stringify(made)).toBe(true)
  const { deck, slides } = made.result ?? made
  const placed = await call("execute", {
    deck,
    script: `const s = "${slides[0]}"
      remove({ targets: get({ target: s }).children })
      const v = variables({})
      const x = v["layout.margin.side"]
      const y = v["layout.region.title.y"]
      const w = v["layout.region.body.w"]
      const bodyY = v["layout.region.body.y"]
      const title = insert({ kind: "text", parent: s, textStyle: "title", text: "Germany led European revenue", box: { x, y, w, h: bodyY - y } })
      insert({ kind: "block", block: "bar", parent: s, title: "", source: "FY26 segment report", box: { x, y: bodyY, w, h: v["layout.region.body.h"] } })
      title`,
  })
  expect(placed.ok, JSON.stringify(placed)).toBe(true)
  await page.goto(`/s/${deck}`)
  await page.locator(`[data-editor-ready="${deck}"]`).waitFor()
  await expect(node(page, placed.result)).toBeVisible({ timeout: 20_000 })
  await expect(page.locator("[data-slide-box]").getByText("Source: FY26 segment report", { exact: true })).toBeVisible()
  await expect(page.locator("[data-fonts-pending]")).toHaveCount(0)
  const spot = await node(page, placed.result).boundingBox()
  await page.mouse.click(spot.x + 40, spot.y + 20)
  await expect(page.locator(`[data-selection-outline="${placed.result}"]`)).toBeAttached()
}

export default { name: "kit-title-standard", design: editor, drive }
