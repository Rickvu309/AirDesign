import { expect } from "@playwright/test"
import { createRequire } from "node:module"
import "../../bin/product-copy.mjs"
import { designing, element, panelTop } from "../doom-design.mjs"
import { logoMarkup, selectPicture } from "./design-logo-pasted.mjs"

const load = createRequire(import.meta.url)
const { picturePanelCopy } = load("../../../../../apps/web/src/copy/picture-panel-copy.ts")
const { newDeckColorNames } = load("../../../../../apps/web/src/editor/testing/new-deck-color-names.ts")

async function drive(kit) {
  const { page } = kit
  await designing(kit)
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
  await page.locator("[data-color-picker]").getByRole("button", { name: newDeckColorNames.text2, exact: true }).click()
  await page.keyboard.press("Escape")
  await expect(field.getByRole("button", { name: picturePanelCopy.removeRecolor, exact: true })).toBeVisible()
  await panelTop(page)
}

export default { name: "design-logo-recolor", design: element, drive }
