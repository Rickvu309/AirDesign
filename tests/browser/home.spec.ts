import { expect, type Page } from "@playwright/test"
import { homeCopy } from "../../apps/web/src/copy/home-copy"
import { productCopy } from "../../apps/web/src/copy/product-copy"
import { settingsCopy } from "../../apps/web/src/copy/settings-copy"
import { products } from "../../packages/doom/src/index.ts"
import { test, forward, signInBrowser } from "./api-stack"
import { newDoomDeck } from "./new-deck"
import { clickSlide, savedNode } from "./editor-deck"

test.use({ viewport: { width: 1600, height: 1000 } })

const titleNode = "s:4"

async function typeTitle(page: Page, text: string) {
  await clickSlide(page, 600, 490)
  await page.keyboard.press("Enter")
  await page.keyboard.type(text)
  await page.keyboard.press("Escape")
}

test("a new deck opens as a doom deck, and the home lists it with its name and a thumbnail of its slide", async ({
  page,
  context,
  stack,
}) => {
  const fontEngineRequests: string[] = []
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname
    if (/\.wasm$|\/layout-[\w-]{8}\.js$|font-layout-licenses/.test(path)) fontEngineRequests.push(path)
  })
  const faults: string[] = []
  page.on("pageerror", (error) => faults.push(error.message))
  const cookie = await stack.signIn()
  await signInBrowser(context, cookie)
  await forward(page, stack)
  await page.goto("/")
  expect(fontEngineRequests).toEqual([])
  await newDoomDeck(page)
  await page.locator("[data-editor-ready]").waitFor()
  await expect(page).toHaveURL(/\/s\/[A-Za-z0-9_-]{1,64}(\?node-id=.*)?$/)
  const deck = new URL(page.url()).pathname.slice("/s/".length)

  const first = "Quarterly review"
  await typeTitle(page, first)
  const opened = { deck, cookie, slide: "s:3" }
  await expect
    .poll(async () => ((await savedNode(stack, opened, titleNode))?.text as { chars: string } | undefined)?.chars)
    .toBe(first)

  await page.getByRole("link", { name: productCopy.goToDecks }).click()
  const card = page.locator(`[data-deck="${deck}"]`)
  await expect(card).toBeVisible()
  await expect(card.getByRole("heading")).toHaveText(first)
  await expect(card.locator("[data-deck-thumbnail]")).toContainText("Quarterly review")
  await expect(card.locator("[data-doom-slide]")).toHaveCount(1)

  await page.getByRole("link", { name: "List view" }).click()
  const row = page.locator("[data-deck-row]").filter({ has: page.getByRole("link", { name: first, exact: true }) })
  await expect(row.locator("[data-deck-thumbnail]")).toContainText(first)
  await expect(row.locator("[data-deck-thumbnail]")).toHaveCSS("width", "80px")
  await row.getByRole("link", { name: first, exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/s/${deck}(\\?node-id=.*)?$`))
  await page.locator("[data-editor-ready]").waitFor()
  await expect(page.locator("[data-slide-box]")).toContainText("Quarterly review")
  expect(faults).toEqual([])
  expect(fontEngineRequests.some((path) => /\/icu-breaks-.*\.wasm$/.test(path))).toBe(true)
  expect(fontEngineRequests.filter((path) => /\/icu-(?!breaks-)/.test(path))).toEqual([])
})

test("a doom deck moves to the Trash and comes back from the home, and its thumbnail paints from the copy on the device", async ({
  page,
  context,
  stack,
}) => {
  const cookie = await stack.signIn()
  await signInBrowser(context, cookie)
  await forward(page, stack)
  await page.goto("/")
  await newDoomDeck(page)
  await page.locator("[data-editor-ready]").waitFor()
  const deck = new URL(page.url()).pathname.slice("/s/".length)
  await page.goto("/")
  const card = page.locator(`[data-deck="${deck}"]`)
  await expect(card.locator("[data-deck-thumbnail]")).toContainText("Untitled")

  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const deckReads: string[] = []
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname
    if (path === doomRoutes.open.path || path === doomRoutes.since.path) deckReads.push(path)
  })
  await page.getByRole("button", { name: productCopy.newDeck, exact: true }).focus()
  await card.getByRole("button", { name: /actions/i }).click()
  await page.getByRole("menuitem", { name: productCopy.moveToTrash }).click()
  await expect(card).toHaveCount(0)

  await page.getByRole("link", { name: "Trash" }).click()
  const trashed = page.locator(`[data-deck="${deck}"]`)
  await expect(trashed).toBeVisible()
  await trashed.getByRole("button", { name: /restore/i }).click()
  await expect(trashed).toHaveCount(0)
  await page.getByRole("link", { name: "Recents" }).click()
  await expect(page.locator(`[data-deck="${deck}"] [data-deck-thumbnail]`)).toContainText("Untitled")
  expect(deckReads).toEqual([])
})

test("Escape while an IME composes in the deck search, as it cancels a conversion in Chrome and in Safari, keeps the query, and a plain Escape then clears it", async ({
  page,
  context,
  stack,
}) => {
  const cookie = await stack.signIn()
  await signInBrowser(context, cookie)
  await forward(page, stack)
  await page.goto("/")
  const search = page.getByRole("searchbox", { name: "Search" })
  await search.click()
  await page.keyboard.type("sales")
  await search.evaluate((field) =>
    field.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", isComposing: true, bubbles: true, cancelable: true }),
    ),
  )
  await expect(search).toHaveValue("sales")
  await search.evaluate((field) =>
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", keyCode: 229, bubbles: true, cancelable: true })),
  )
  await expect(search).toHaveValue("sales")
  await page.keyboard.press("Escape")
  await expect(search).toHaveValue("")
})

for (const [screen, width, height] of [
  ["a wide window", 1470, 923],
  ["the narrowest window with a sidebar", 840, 700],
  ["a phone", 390, 844],
  ["a small phone", 320, 640],
] as const)
  test(`the cards stay where they are when the files of a person with decks and pages load in ${screen}`, async ({
    page,
    context,
    stack,
  }) => {
    const { deckRoutes, doomRoutes } = await import("../../packages/catalog/src/index.ts")
    const cookie = await stack.signIn()
    await signInBrowser(context, cookie)
    await forward(page, stack)
    const made = `${String(width)}-${Date.now().toString(36)}`
    for (const product of products)
      expect((await stack.post(doomRoutes.create.path, { deck: `${product}-${made}`, product }, cookie)).status).toBe(
        200,
      )
    let load: () => void = () => undefined
    const held = new Promise<void>((resolve) => (load = resolve))
    await page.route(`**${deckRoutes.list.path}`, async (route) => {
      await held
      await route.fallback()
    })
    await page.setViewportSize({ width, height })
    await page.goto("/all")
    const top = () =>
      page
        .locator("article")
        .first()
        .evaluate((card) => card.getBoundingClientRect().top)
    await expect(page.locator("[data-loading]")).toBeVisible()
    const waiting = await top()
    const filter = page.getByRole("group", { name: homeCopy.filter })
    await expect(filter).toHaveCount(0)
    load()
    await expect(page.locator(`[data-deck="page-${made}"]`)).toBeVisible()
    await expect(filter).toBeVisible()
    expect(await top()).toBe(waiting)
    const title = await page.getByRole("heading", { level: 1 }).boundingBox()
    const choices = await filter.boundingBox()
    const next = await page
      .getByRole("button", { name: width < 840 ? settingsCopy.account : productCopy.newDeck, exact: true })
      .boundingBox()
    if (title === null || choices === null || next === null) throw new Error("the title row is not drawn")
    expect(choices.x).toBeGreaterThanOrEqual(title.x + title.width)
    expect(next.x).toBeGreaterThanOrEqual(choices.x + choices.width)
    expect(next.x + next.width).toBeLessThanOrEqual(width)
  })

test("Recents and All files align their cards and keep wide previews close to a slide's shape", async ({
  page,
  context,
  stack,
}) => {
  await signInBrowser(context, await stack.signIn())
  await forward(page, stack)
  await page.setViewportSize({ width: 1470, height: 923 })
  await page.goto("/")
  await newDoomDeck(page)
  await page.locator("[data-editor-ready]").waitFor()
  const deck = new URL(page.url()).pathname.split("/").at(-1)
  const card = page.locator(`[data-deck="${deck}"]`)
  const preview = card.locator("[data-deck-preview]")
  const heading = page.getByRole("heading", { level: 1 })
  async function geometry() {
    await expect(preview).toBeVisible()
    const top = await card.evaluate((element) => element.getBoundingClientRect().top)
    const bottom = await heading.evaluate((element) => element.getBoundingClientRect().bottom)
    const { width, height } = await preview.evaluate((element) => {
      const box = element.getBoundingClientRect()
      return { width: box.width, height: box.height }
    })
    return { gap: top - bottom, height, aspect: width / height }
  }

  await page.getByRole("link", { name: productCopy.goToDecks }).click()
  const recents = await geometry()
  await page.getByRole("link", { name: homeCopy.allFiles, exact: true }).click()
  const all = await geometry()
  expect(all.gap).toBe(recents.gap)
  expect(all.height).toBe(recents.height)

  await page.setViewportSize({ width: 1920, height: 1080 })
  for (const name of ["Recents", homeCopy.allFiles]) {
    await page.getByRole("link", { name, exact: true }).click()
    expect(Math.abs((await geometry()).aspect - 16 / 9)).toBeLessThan(0.05)
  }
})
