import { expect } from "@playwright/test"
import { placeBlock } from "../block-placed.mjs"
import { editor } from "../editor-screen.mjs"

async function drive(kit) {
  const { page } = kit
  await placeBlock(kit, { format: "wide", block: "message-with-support", box: { x: 120, y: 280 } })
  const words = page.locator("[data-slide-box] [data-node]", { hasText: /^Strong demand$/ })
  const { x, y, height } = await words.last().boundingBox()
  const heading = { x: x + 12, y: y + height / 2 }
  const outlines = page.locator("[data-selection-outline]")
  await page.mouse.click(heading.x, heading.y)
  await expect(outlines).toHaveCount(1)
  for (let step = 0; step < 2; step += 1) {
    const before = await outlines.first().getAttribute("data-selection-outline")
    await page.mouse.dblclick(heading.x, heading.y)
    await expect(outlines.first()).not.toHaveAttribute("data-selection-outline", before)
  }
}

export default { name: "message-with-support-card-selected", design: editor, drive }
