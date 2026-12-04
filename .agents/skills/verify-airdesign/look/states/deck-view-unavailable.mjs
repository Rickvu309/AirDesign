import { openDoomDeck } from "../doom-deck.mjs"

async function drive(kit) {
  const { page, deck } = await openDoomDeck(kit)
  await page.goto("about:blank")
  await page.route(`**${kit.doomRoutes.open.path}`, (route) => route.fulfill({ status: 503, body: "" }))
  const answered = page.waitForResponse(`**${kit.doomRoutes.open.path}`)
  await page.goto(`/deck-view.html?deck=${deck}`)
  await answered
  await page
    .locator("[data-deck-view-closed]")
    .waitFor({ timeout: 3000 })
    .catch(() => undefined)
}

export default { name: "deck-view-unavailable", design: null, drive }
