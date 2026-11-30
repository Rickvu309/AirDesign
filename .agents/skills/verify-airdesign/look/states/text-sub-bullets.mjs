import { expect } from "@playwright/test"
import { node, openDoomDeck, spot } from "../doom-deck.mjs"
import { editText, leaveText, textLayer } from "../doom-text.mjs"

async function drive(kit) {
  const { page } = kit
  await openDoomDeck(kit, [
    textLayer(
      "t:1",
      "Costs fall 12%\nHiring pauses in Q3\nTwo shifts cover the peak\nOvertime ends in March",
      spot(160, 640, 1200, 320),
    ),
  ])
  await editText(page, "t:1")
  await page.keyboard.press("ControlOrMeta+a")
  await page.keyboard.press("ControlOrMeta+Shift+8")
  await page.keyboard.press("ArrowLeft")
  await page.keyboard.press("ArrowDown")
  for (const _ of [1, 2]) {
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Tab")
  }
  await leaveText(page)
  await page.keyboard.press("Escape")
  await expect(page.locator("[data-selection-outline]")).toHaveCount(0)
  await expect(node(page, "t:1").locator("[data-label]")).toHaveCount(4)
  const lefts = await node(page, "t:1")
    .locator("[data-line]")
    .evaluateAll((lines) => lines.map((line) => line.offsetLeft))
  expect(lefts[1]).toBe(lefts[0])
  expect([lefts[2], lefts[3]].every((left) => left > lefts[0])).toBe(true)
}

export default { name: "text-sub-bullets", design: "/screens/s43-08-editor-tools-text-format", drive }
