import { expect } from "@playwright/test"
import { editorCopy } from "../../bin/product-copy.mjs"
import { openDoomDeck } from "../doom-deck.mjs"

async function drive(kit) {
  const { page } = kit
  await openDoomDeck(kit)
  await page.getByRole("button", { name: editorCopy.actions, exact: true }).click()
  await page.locator("[data-actions-panel] input").fill("stripe")
  await expect(page.locator("[data-logo-option] img").first()).toBeVisible()
  await expect
    .poll(() => page.locator("[data-logo-option] img").evaluateAll((all) => all.every((each) => each.complete)))
    .toBe(true)
}

export default { name: "actions-logo-found", design: null, drive }
