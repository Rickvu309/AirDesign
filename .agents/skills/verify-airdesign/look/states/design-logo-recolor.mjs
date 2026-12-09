import { expect } from "@playwright/test"
import { createRequire } from "node:module"
import "../../bin/product-copy.mjs"
import { designing, element, panelTop } from "../doom-design.mjs"
import { readDoom } from "../doom-deck.mjs"
import { logoMarkup, selectPicture } from "./design-logo-pasted.mjs"

const load = createRequire(import.meta.url)
const { picturePanelCopy } = load("../../../../../apps/web/src/copy/picture-panel-copy.ts")
const rgbOf = (hex) => `rgb(${[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(", ")})`

async function drive(kit) {
  const { page } = kit
  const opened = await designing(kit)
  const { fold } = await readDoom(kit, opened)
  const text2 = Object.values(fold.nodes).find((node) => node.theme !== undefined).theme.colors.text2
  await page.evaluate((markup) => {
    const transfer = new DataTransfer()
    transfer.setData("text/plain", markup)
    document
      .querySelector("[data-editor-stage]")
      .dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: transfer }))
  }, logoMarkup)
  await selectPicture(page)
  const field = page.getByRole("group", { name: picturePanelCopy.recolor, exact: true })
  await field.getByRole("button", { name: new RegExp(`^${picturePanelCopy.recolor}`) }).click()
  await page
    .locator(`[data-color-picker] button[style*="${rgbOf(text2)}"]`)
    .first()
    .click()
  await page.keyboard.press("Escape")
  await expect(field.getByRole("button", { name: picturePanelCopy.removeRecolor, exact: true })).toBeVisible()
  await panelTop(page)
}

export default { name: "design-logo-recolor", design: element, drive }
