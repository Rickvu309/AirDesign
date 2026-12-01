import { expect } from "@playwright/test"
import { mobileDeck } from "./mobile-deck.mjs"

async function drive(kit) {
  const { deck } = await mobileDeck(kit)
  await kit.page.goto("/")
  const card = kit.page.locator(`[data-deck="${deck}"]`)
  await expect(card.locator("[data-deck-thumbnail]")).toBeVisible()
}

export default { name: "mobile-home", design: null, drive }
