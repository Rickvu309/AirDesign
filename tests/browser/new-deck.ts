import { homeCopy } from "../../apps/web/src/copy/home-copy"
import type { Page } from "@playwright/test"

export async function newDoomDeck(page: Page): Promise<void> {
  await page.getByRole("button", { name: homeCopy.newFile, exact: true }).click()
  await page.getByRole("menuitem", { name: homeCopy.kinds.deck, exact: true }).click()
  await page.getByRole("menuitem", { name: homeCopy.autoSize }).click()
}
