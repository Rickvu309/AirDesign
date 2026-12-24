import { expect } from "@playwright/test"
import { productCopy, editorFileCopy, slideListCopy } from "../../bin/product-copy.mjs"
import { openDoomDeck, readDoom, spot } from "../doom-deck.mjs"
import { textLayer } from "../doom-text.mjs"

const name = "Quarterly review"

export async function mobileDeck(kit) {
  const opened = await openDoomDeck(kit, [
    textLayer("m:1", "FIELD NOTES   /   01", spot(128, 118, 1120, 90), {
      spans: [{ end: 20, size: 42 }],
    }),
    textLayer("m:2", "Quarterly review", spot(128, 330, 1650, 190), {
      style: "title",
      spans: [{ end: 16, size: 144 }],
    }),
    textLayer("m:3", "What we learned this quarter", spot(128, 570, 1280, 120), {
      spans: [{ end: 28, size: 52 }],
    }),
  ])
  const { page, doomRoutes, post } = kit
  const { fold } = await readDoom(kit, opened)
  const placeholders = Object.values(fold.nodes).filter(
    (node) => node.parent?.id === opened.slide && !node.id.startsWith("m:"),
  )
  const cleared = await post(
    doomRoutes.edit,
    {
      deck: opened.deck,
      edit: {
        once: "mobile-proof-clear-placeholders",
        author: { kind: "person", id: "other-tab" },
        writes: placeholders.map(({ id }) => ({ node: id, prop: "parent", value: null })),
      },
    },
    opened.cookie,
  )
  expect(cleared.json.ok).toBe(true)
  await page.getByRole("button", { name: new RegExp(`^${editorFileCopy.deck.rename}:`) }).click()
  const title = page.getByRole("textbox", { name: editorFileCopy.deck.name })
  await title.fill(name)
  await title.press("Enter")
  await page.getByRole("button", { name: slideListCopy.deck.addSlide, exact: true }).first().click()
  await expect(page.locator("[data-slide-entry]")).toHaveCount(2)
  await expect
    .poll(
      async () => Object.values((await readDoom(kit, opened)).fold.nodes).filter(({ type }) => type === "slide").length,
    )
    .toBe(2)
  await expect
    .poll(async () => (await kit.post(kit.deckRoutes.list, {}, opened.cookie)).json.decks?.[0]?.name)
    .toBe(name)
  await page.setViewportSize({ width: 390, height: 844 })
  const phone = await page.context().newCDPSession(page)
  await phone.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 })
  return opened
}

async function drive(kit) {
  const { deck, slide } = await mobileDeck(kit)
  await kit.page.goto(`/s/${deck}?node-id=${encodeURIComponent(slide)}`)
  await expect(kit.page.locator("[data-view-slide], [data-slide-box]").first()).toBeVisible()
}

export default { name: "mobile-deck", design: null, drive }
