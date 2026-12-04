import { expect } from "@playwright/test"
import { editorCopy } from "../../bin/product-copy.mjs"
import { openDoomDeck, slowPaint } from "../doom-deck.mjs"

async function drive(kit) {
  const { page } = kit
  await openDoomDeck(kit)
  const actions = page.getByRole("button", { name: editorCopy.actions, exact: true })
  const words = page.locator("[data-actions-panel] input")
  await actions.click()
  await words.fill("stripe")
  await page.locator('[data-logo-option="logos"]').first().click()
  await expect(page.locator('[data-slide-box] [data-paint="image"]')).toHaveCount(1, slowPaint)
  await actions.click()
  await words.fill("stripe")
  await expect(page.locator('[data-logo-option="stored"] img')).toBeVisible()
  await expect(page.locator('[data-logo-option="logos"] img').first()).toBeVisible()
  await expect
    .poll(() => page.locator("[data-logo-option] img").evaluateAll((all) => all.every((each) => each.complete)))
    .toBe(true)
}

export default { name: "actions-logo-in-deck", design: null, drive }
