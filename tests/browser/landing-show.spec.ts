import { expect, type Page } from "@playwright/test"
import { test } from "./deck-test"
import { serveSite, signedOut, type ServedSite } from "./site-server.ts"

let site: ServedSite

test.beforeAll(async () => {
  site = await serveSite()
})

test.afterAll(async () => {
  await site.close()
})

test.use({ storageState: signedOut, viewport: { width: 1470, height: 923 } })

async function open(page: Page, reducedMotion: "reduce" | "no-preference") {
  await page.emulateMedia({ reducedMotion })
  await page.goto(site.origin)
  await page.evaluate(() => document.fonts.ready)
}

function frames(page: Page, count: number): Promise<void> {
  return page.evaluate(
    (left) =>
      new Promise<void>((resolve) => {
        const next = (still: number) => (still === 0 ? resolve() : requestAnimationFrame(() => next(still - 1)))
        next(left)
      }),
    count,
  )
}

const hero = (page: Page) => page.locator("[data-hero]")
const agents = (page: Page) => page.locator("#agents")
const pauseIn = (section: ReturnType<typeof hero>) => section.getByRole("button", { name: /^Pause the/ })
const chip = (page: Page, name: string) => hero(page).getByRole("button", { name, exact: true })
const shownScenes = (page: Page) =>
  hero(page)
    .locator("[data-scene]")
    .evaluateAll((scenes: HTMLElement[]) =>
      scenes.filter((scene) => getComputedStyle(scene).visibility === "visible").map((scene) => scene.dataset.scene),
    )
const topColor = (page: Page) =>
  page
    .locator("meta[name=theme-color]")
    .first()
    .evaluate((meta: HTMLMetaElement) => meta.content)
const heroArt = (page: Page) =>
  hero(page).evaluate((section) => [
    section.querySelector("[data-typed]")?.textContent,
    ...[...section.querySelectorAll("[data-hero-aira], [data-hero-aira] *, [data-scene] *")].map((part) =>
      [part.getAttribute("style"), part.getAttribute("transform")].join(),
    ),
  ])
const jumpTo = (page: Page, selector: string) =>
  page.locator(selector).evaluate((part) => part.scrollIntoView({ behavior: "instant", block: "start" }))
const toys = (page: Page) => page.locator("[data-toy]:visible")
const toyPlaces = (page: Page) =>
  toys(page).evaluateAll((pictures: HTMLElement[]) => pictures.map((picture) => picture.style.transform))
const cursorPlaces = (page: Page) =>
  agents(page)
    .locator("[data-cursor]")
    .evaluateAll((cursors: HTMLElement[]) => cursors.map((cursor) => cursor.style.transform))

test("a keyboard visitor pauses the headline show, holds it still and plays it on", async ({ page }) => {
  await open(page, "no-preference")
  const pause = pauseIn(hero(page))
  await expect(pause).toHaveAttribute("aria-pressed", "false")
  await pause.focus()
  await page.keyboard.press("Space")
  await expect(pause).toHaveAttribute("aria-pressed", "true")
  const held = await heroArt(page)
  await frames(page, 6)
  expect(await heroArt(page)).toEqual(held)
  await page.keyboard.press("Space")
  await expect(pause).toHaveAttribute("aria-pressed", "false")
  await expect.poll(() => heroArt(page)).not.toEqual(held)
})

test("a paused show stays paused out of view, and played on out of view it waits for the visitor", async ({ page }) => {
  await open(page, "no-preference")
  const pause = pauseIn(hero(page))
  await pause.click()
  const held = await heroArt(page)
  await jumpTo(page, "#pricing")
  await frames(page, 6)
  await jumpTo(page, "[data-hero]")
  await frames(page, 6)
  expect(await heroArt(page)).toEqual(held)
  await jumpTo(page, "#pricing")
  await frames(page, 6)
  await pause.evaluate((button: HTMLButtonElement) => button.click())
  await frames(page, 6)
  expect(await heroArt(page)).toEqual(held)
  await jumpTo(page, "[data-hero]")
  await expect.poll(() => heroArt(page)).not.toEqual(held)
})

test("a paused show still changes to the style a visitor picks", async ({ page }) => {
  await open(page, "no-preference")
  await pauseIn(hero(page)).click()
  const opening = await topColor(page)
  await chip(page, "Burgers").click()
  await expect(chip(page, "Burgers")).toHaveAttribute("aria-pressed", "true")
  await expect(chip(page, "Summer")).toHaveAttribute("aria-pressed", "false")
  expect(await shownScenes(page)).toEqual(["bite"])
  expect(await topColor(page)).not.toBe(opening)
})

test("picking a style while the show plays makes Aira type the ask first", async ({ page }) => {
  await open(page, "no-preference")
  await chip(page, "Couture").click()
  await expect(hero(page).locator("[data-typed]")).toHaveText("Now make it couture.")
  await expect(chip(page, "Couture")).toHaveAttribute("aria-pressed", "true")
})

test("an agent does its work when its switch is pressed, and undoes it when pressed again", async ({ page }) => {
  await open(page, "no-preference")
  await agents(page).scrollIntoViewIfNeeded()
  const codex = agents(page).getByRole("button", { name: /Codex/ })
  await codex.focus()
  await page.keyboard.press("Enter")
  await expect(codex).toHaveAttribute("aria-pressed", "true")
  await expect(agents(page).locator('[data-when="english"]').first()).toHaveAttribute("data-off", "")
  await codex.press("Enter")
  await expect(codex).toHaveAttribute("aria-pressed", "false")
})

test("on a phone a switch works while the poster above it is off the screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await open(page, "no-preference")
  const price = agents(page).getByRole("button", { name: /Your agent/ })
  await price.evaluate((button) => button.scrollIntoView({ behavior: "instant", block: "start" }))
  await expect(agents(page).locator("[data-poster]")).not.toBeInViewport()
  await price.evaluate((button: HTMLButtonElement) => button.click())
  await expect(price).toHaveAttribute("aria-pressed", "true")
})

test("the agents hold still while their poster is paused", async ({ page }) => {
  await open(page, "no-preference")
  await agents(page).scrollIntoViewIfNeeded()
  const start = await cursorPlaces(page)
  await expect.poll(() => cursorPlaces(page)).not.toEqual(start)
  await pauseIn(agents(page)).click()
  const held = await cursorPlaces(page)
  await frames(page, 6)
  expect(await cursorPlaces(page)).toEqual(held)
})

test("the deck and the ads finish their story by the end of the scroll", async ({ page }) => {
  await open(page, "no-preference")
  for (const section of ["#air-deck", "#air-page"]) {
    await page
      .locator(section)
      .evaluate((part: HTMLElement) =>
        window.scrollTo({ top: part.offsetTop + part.offsetHeight - innerHeight, behavior: "instant" }),
      )
    const caption = page.locator(section).locator("[data-caption]").last()
    await expect(caption).toHaveAttribute("data-on", "")
    await expect(caption).toBeInViewport({ ratio: 1 })
  }
  await expect(page.locator("#air-deck [data-share]").last()).toHaveText("88")
})

test("a product at the end can be thrown, and comes to rest again", async ({ page }) => {
  await open(page, "no-preference")
  await expect(toys(page)).toHaveCount(0)
  await jumpTo(page, "[data-finale]")
  const rested = async () => {
    const before = await toyPlaces(page)
    await frames(page, 6)
    return before.length > 0 && before.join() === (await toyPlaces(page)).join()
  }
  await expect.poll(rested, { timeout: 15_000 }).toBe(true)
  const burger = page.locator('[data-toy][src*="burger"]')
  const from = await burger.boundingBox()
  if (from === null) throw new Error("no burger")
  const hand = { x: from.x + from.width / 2, y: from.y + from.height / 2 }
  await page.mouse.move(hand.x, hand.y)
  await page.mouse.down()
  await page.mouse.move(hand.x + 60, hand.y - 300, { steps: 6 })
  await expect.poll(async () => (await burger.boundingBox())?.y ?? from.y).toBeLessThan(from.y - 150)
  await page.mouse.up()
  await expect.poll(rested, { timeout: 15_000 }).toBe(true)
  expect((await burger.boundingBox())?.y ?? 0).toBeGreaterThan(from.y - 150)
})

test("without scripts the deck, the ads and the poster can still be seen", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1470, height: 923 } })
  const page = await context.newPage()
  await page.goto(site.origin)
  for (const picture of ["#air-deck img.slide", "#air-page img.campaign"])
    await expect(page.locator(picture).first()).toBeVisible()
  await expect(page.locator('#agents [data-when="hot spanish"][data-off]')).toHaveCount(1)
  await expect(page.locator("[data-chip]").first()).toBeHidden()
  await context.close()
})

test("with reduced motion every scene is finished, nothing moves and there is nothing to pause", async ({ page }) => {
  await open(page, "reduce")
  await expect(page.locator("[data-demo-pause]:visible")).toHaveCount(0)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  expect(await shownScenes(page)).toEqual(["board"])
  const held = await heroArt(page)
  await frames(page, 6)
  expect(await heroArt(page)).toEqual(held)
  await chip(page, "Sneakers").click()
  expect(await shownScenes(page)).toEqual(["kick"])
  await expect(page.locator("#air-deck [data-share]").last()).toHaveText("88")
  const price = agents(page).getByRole("button", { name: /Your agent/ })
  await price.click()
  await expect(price).toHaveAttribute("aria-pressed", "true")
})
