import { expect } from "@playwright/test"
import { editorCopy } from "../../bin/product-copy.mjs"
import { slowPaint } from "../doom-deck.mjs"
import { designing, element, panelTop } from "../doom-design.mjs"

async function drive(kit) {
  const { page } = kit
  await designing(kit)
  await page.getByRole("button", { name: editorCopy.actions, exact: true }).click()
  await page.locator("[data-actions-panel] input").fill("caterpillar")
  await page.locator('[data-logo-option="simple-icons"]').first().click()
  await expect(page.locator("[data-brand-color]")).toBeVisible(slowPaint)
  await panelTop(page)
}

export default { name: "design-brand-color", design: element, drive }
