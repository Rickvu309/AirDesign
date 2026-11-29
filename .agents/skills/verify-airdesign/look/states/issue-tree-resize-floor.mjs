import { expect } from "@playwright/test"
import { placeBlock } from "../block-placed.mjs"
import { grip, hold } from "../doom-canvas.mjs"
import { editor } from "../editor-screen.mjs"

async function drive(kit) {
  const { page } = kit
  const root = await placeBlock(kit, { format: "wide", block: "issue-tree", box: { x: 120, y: 280 } })
  const costs = await page.locator("[data-slide-box]").getByText("Costs rose", { exact: true }).boundingBox()
  await page.mouse.click(costs.x + costs.width / 2, costs.y + costs.height / 2)
  await expect(page.locator(`[data-selection-outline="${root}"]`)).toBeAttached()
  const right = await grip(page, "right")
  const slide = await page.locator("[data-slide-box]").boundingBox()
  await hold(page, right, { x: slide.x + slide.width * 0.4, y: right.y }, 12)
}

export default { name: "issue-tree-resize-floor", design: editor, drive }
