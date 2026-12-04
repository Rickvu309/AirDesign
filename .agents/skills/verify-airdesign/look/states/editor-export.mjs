import { expect } from "@playwright/test"
import * as copy from "../../bin/product-copy.mjs"
import { openDoomDeck } from "../doom-deck.mjs"

async function drive(kit) {
  const { page } = kit
  await openDoomDeck(kit)
  const share = copy.templateCopy?.share
  if (share === undefined) {
    await page.getByRole("button", { name: copy.exportCopy.action, exact: true }).click()
  } else {
    await page.getByRole("button", { name: share, exact: true }).click()
    await page.getByRole("tab", { name: copy.templateCopy.exportTab }).click()
  }
  await expect(page.locator("[data-export-dialog]")).toBeVisible()
}

export default { name: "editor-export", design: "/screens/s61-02-export-export-pdf-options", drive }
