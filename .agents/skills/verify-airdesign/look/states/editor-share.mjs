import { expect } from "@playwright/test"
import * as copy from "../../bin/product-copy.mjs"
import { openDoomDeck } from "../doom-deck.mjs"

async function drive(kit) {
  await openDoomDeck(kit)
  await kit.page.getByRole("button", { name: copy.templateCopy?.share, exact: true }).click()
  await expect(kit.page.locator('[data-share-dialog="share"] [data-access-option="restricted"]')).toBeVisible()
}

export default { name: "editor-share", design: "/screens/s51-02-templates-share-deck-dialog", drive }
