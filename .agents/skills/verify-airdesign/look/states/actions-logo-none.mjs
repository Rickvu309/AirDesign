import { expect } from "@playwright/test"
import { editorCopy } from "../../bin/product-copy.mjs"
import { openDoomDeck } from "../doom-deck.mjs"

async function drive(kit) {
  const { page } = kit
  await openDoomDeck(kit)
  await page.getByRole("button", { name: editorCopy.actions, exact: true }).click()
  await page.locator("[data-actions-panel] input").fill("zqxvbrand-nonexistent-4471.com")
  await expect(page.locator("[data-logo-line]")).toHaveText(editorCopy.noLogo)
}

export default { name: "actions-logo-none", design: null, drive }
