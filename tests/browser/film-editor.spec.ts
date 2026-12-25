import { createHash, randomBytes } from "node:crypto"
import { readFile } from "node:fs/promises"
import { expect, type BrowserContext, type Page } from "@playwright/test"
import * as doom from "../../packages/doom/src/index.ts"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { productCopy } from "../../apps/web/src/copy/product-copy.ts"
import { slideListCopy, slideMenuCopy } from "../../apps/web/src/copy/slide-list-copy.ts"
import { undoCopy } from "../../apps/web/src/copy/undo-copy.ts"
import { sampleActor, sampleShot } from "../../packages/film/src/testing/sample-film.ts"
import { forward, signInBrowser, type Stack, test } from "./api-stack"
import { landProps, serveOriginals } from "./editor-deck"
import { filmGrounds } from "./film-editor-art"
import { covers } from "./gesture"

const blue = [128, 192, 240]
const green = [0, 112, 48]
const names = ["Out of the box", "Up close"]

async function openFilm(page: Page, context: BrowserContext, stack: Stack) {
  await page.setViewportSize({ width: 960, height: 600 })
  const { deckRoutes, doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const cookie = await stack.signIn()
  await signInBrowser(context, cookie)
  await forward(page, stack)
  await serveOriginals(page, stack.originals)
  const deck = `film${randomBytes(6).toString("hex")}`
  await stack.createFilm(deck, cookie)
  const bytes = await readFile("tests/fixtures/logos/png-dark-transparent.png")
  const sha256 = createHash("sha256").update(bytes).digest("hex")
  const signed = (await stack.post(deckRoutes.mediaUpload.path, { deck, bytes: bytes.length, sha256 }, cookie))
    .json as { readonly url: string; readonly headers: Record<string, string> }
  stack.originals.put(signed.url, new Uint8Array(bytes), signed.headers)
  const view = doom.readFold((await stack.post(doomRoutes.open.path, { deck }, cookie)).json.fold)!
  const file = { deck, cookie }
  const [first] = doom.slidesOf(view)
  const place = doom.parentOf(first!)!
  for (const [index, name] of names.entries()) {
    const slide = index === 0 ? first!.id : "sh:2"
    const { id: _, ...shot } = sampleShot({ ground: filmGrounds[index]!, actors: [sampleActor({ cast: "box" })] })
    const props = { ...shot, word: { ...shot.word, ink: filmGrounds[0] }, sound: "hit" }
    const parent = { id: place.id, at: doom.orderKeyBetween(place.at, null) }
    await landProps(stack, file, slide, { ...(index === 0 ? {} : { type: "slide", parent }), name })
    await landProps(stack, file, `fr:${String(index)}`, {
      type: "frame",
      parent: { id: slide, at: doom.orderKeyBetween(null, null) },
      box: { x: 0, y: 0, w: 1920, h: 1080, rotation: 0, flipH: false, flipV: false },
      origin: { block: "film/shot", props },
    })
  }
  await landProps(stack, file, doom.deckNode(view)!.id, {
    "film.material.box": {
      name: "Box",
      from: { media: sha256 },
      made: { cut: sha256 },
      thick: 0.4,
      colors: [filmGrounds[0]],
    },
  })
  return deck
}

const opened = (page: Page) => expect(page.locator("[data-film-ready]")).toBeVisible({ timeout: 20_000 })
const shot = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^Shot \\d, ${name}`) })
const clock = (page: Page) => page.locator("[data-film-clock]")
const tempo = (page: Page) => page.getByRole("slider", { name: filmCopy.tempo })
const corner = (page: Page) =>
  page.locator("[data-film-stage]").evaluate((canvas: HTMLCanvasElement) => {
    const [red, green, blue] = canvas.getContext("2d")!.getImageData(8, 8, 1, 1).data
    return [red!, green!, blue!]
  })
const showsGround = (page: Page, wanted: readonly number[]) =>
  expect
    .poll(async () => Math.max(...(await corner(page)).map((value, at) => Math.abs(value - wanted[at]!))), {
      timeout: 20_000,
    })
    .toBeLessThan(24)

async function drag(page: Page, from: ReturnType<Page["locator"]>, dx: number) {
  await from.hover()
  const box = (await from.boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.down()
  await page.mouse.move(x + dx, y, { steps: 4 })
}

test("a film plays shot by shot, and its tempo and lengths change under the hand and stay", async ({
  page,
  context,
  stack,
}) => {
  covers("film-play", "film-step", "film-start", "film-end")
  const deck = await openFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await expect(clock(page)).toHaveText("0:00.0 / 0:04.0")
  await showsGround(page, blue)

  await page.keyboard.press("End")
  await expect(shot(page, "Up close")).toHaveAttribute("aria-current", "true")
  await showsGround(page, green)
  await page.keyboard.press("Home")
  await page.keyboard.press("ArrowRight")
  await expect(clock(page)).toHaveText("0:00.5 / 0:04.0")
  await page.keyboard.press(" ")
  await expect(page.getByRole("button", { name: filmCopy.pause })).toBeVisible()
  await expect(shot(page, "Up close")).toHaveAttribute("aria-current", "true")
  await page.keyboard.press(" ")
  await expect(page.getByRole("button", { name: filmCopy.play })).toBeVisible()

  await shot(page, "Up close").focus()
  await page.keyboard.press("Enter")
  await expect(clock(page)).toHaveText("0:02.0 / 0:04.0")
  await drag(page, tempo(page), -180)
  await expect(clock(page)).toHaveText("0:04.0 / 0:08.0")
  await page.mouse.up()
  await expect(tempo(page)).toHaveAttribute("aria-valuenow", "60")
  await showsGround(page, green)

  const length = page.getByRole("slider", { name: filmCopy.length("Out of the box") })
  const { width } = (await shot(page, "Out of the box").boundingBox())!
  await drag(page, length, width / 2)
  await expect(length).toHaveAttribute("aria-valuetext", filmCopy.beats(6))
  await page.keyboard.press("Escape")
  await expect(length).toHaveAttribute("aria-valuetext", filmCopy.beats(4))
  await page.mouse.up()
  await drag(page, length, width / 2)
  await page.mouse.up()
  await expect(clock(page)).toHaveText("0:06.0 / 0:10.0")
  await page.getByRole("button", { name: undoCopy.undo }).click()
  await expect(length).toHaveAttribute("aria-valuetext", filmCopy.beats(4))
  await page.getByRole("button", { name: undoCopy.undo }).click()
  await expect(clock(page)).toHaveText("0:02.0 / 0:04.0")
  await page.getByRole("button", { name: undoCopy.redo }).click()
  await expect(clock(page)).toHaveText("0:04.0 / 0:08.0")
  await expect(page.getByRole("status").filter({ hasText: productCopy.saved })).toBeAttached()

  await page.reload()
  await expect(clock(page)).toHaveText("0:00.0 / 0:08.0")
})

test("play answers every press, and plays a film to the end it has after a change", async ({
  page,
  context,
  stack,
}) => {
  const deck = await openFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  await opened(page)
  const [play, pause] = [filmCopy.play, filmCopy.pause].map((name) => page.getByRole("button", { name, exact: true }))
  await page.evaluate(() => {
    const press = () => window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }))
    press()
    press()
  })
  await expect(play!).toBeVisible()

  await tempo(page).focus()
  await page.keyboard.press(" ")
  await expect(pause!).toBeVisible()
  await page.keyboard.press("Shift+ArrowDown")
  await expect(clock(page)).toContainText("/ 0:04.3")
  await expect(play!).toBeVisible({ timeout: 15_000 })
  await expect(clock(page)).toHaveText("0:04.3 / 0:04.3")

  await page.keyboard.press("Tab")
  await expect(page.getByRole("button", { name: undoCopy.undo })).toBeFocused()
  await page.keyboard.press(" ")
  await expect(tempo(page)).toHaveAttribute("aria-valuenow", "120")
  await expect(play!).toBeVisible()
})

test("the choices under the stage show the film's own thing", async ({ page, context, stack }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const deck = await openFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  await opened(page)
  const { groups, ideas, choice } = filmCopy
  await page.getByRole("button", { name: groups.around, exact: true }).click()
  await expect
    .poll(
      () =>
        page
          .getByRole("button", { name: choice(groups.around, ideas.behind) })
          .locator("canvas")
          .evaluate((canvas: HTMLCanvasElement) => {
            const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height)
            return new Set(data).size
          }),
      { timeout: 25_000 },
    )
    .toBeGreaterThan(8)
})

test("a choice under the stage is made and undone, by pointer and by keys", async ({ page, context, stack }) => {
  covers("film-shut")
  await page.emulateMedia({ reducedMotion: "reduce" })
  const deck = await openFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await page.keyboard.press("End")
  await expect(shot(page, "Up close")).toHaveAttribute("aria-current", "true")
  const { groups, ideas, choice } = filmCopy
  const around = page.getByRole("button", { name: groups.around, exact: true })
  await around.click()
  const ring = page.getByRole("button", { name: choice(groups.around, ideas.orbit) })
  await expect(ring).toHaveAttribute("aria-pressed", "false")
  await ring.click()
  await expect(ring).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByRole("button", { name: filmCopy.play, exact: true })).toBeVisible()
  await page.getByRole("button", { name: undoCopy.undo }).click()
  await expect(ring).toHaveAttribute("aria-pressed", "false")
  await around.focus()
  await page.keyboard.press("Tab")
  await page.keyboard.press("Tab")
  await page.keyboard.press("Tab")
  await page.keyboard.press("Tab")
  await page.keyboard.press("Tab")
  await expect(page.getByRole("button", { name: choice(groups.around, ideas.floor) })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(ring).toHaveCount(0)
  await expect(around).toHaveAttribute("aria-expanded", "false")
  await expect(around).toBeFocused()
})

test("a choice that makes a shot longer plays to the shot's new end and stops there", async ({
  page,
  context,
  stack,
}) => {
  const deck = await openFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await drag(page, tempo(page), 300)
  await page.mouse.up()
  for (const name of names) {
    await page.getByRole("slider", { name: filmCopy.length(name) }).focus()
    for (let beats = 4; beats > 1; beats--) await page.keyboard.press("ArrowDown")
  }
  await page.keyboard.press("Home")
  await expect(clock(page)).toHaveText("0:00.0 / 0:00.6")
  const { groups, ideas, choice } = filmCopy
  await page.getByRole("button", { name: groups.animate, exact: true }).click()
  await page.getByRole("button", { name: choice(groups.animate, ideas.out) }).click()
  await expect(clock(page)).toHaveText("0:01.2 / 0:01.5", { timeout: 15_000 })
  await expect(page.getByRole("button", { name: filmCopy.play, exact: true })).toBeVisible()
  await expect(shot(page, "Out of the box")).toHaveAttribute("aria-current", "true")
})

const takesOf = (page: Page) => {
  const view = page.getByRole("group", { name: filmCopy.sideBySide })
  const tiles = view.getByRole("button")
  const names = async () => {
    await expect(tiles).toHaveCount(4)
    return tiles.evaluateAll((all) => all.map((tile) => tile.getAttribute("aria-label")!.replace(/^.*: /, "")))
  }
  return { open: page.getByRole("button", { name: new RegExp(`^${filmCopy.takes}`) }), view, tiles, names }
}

test("four takes of a shot are drawn side by side", async ({ page, context, stack }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const deck = await openFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  await opened(page)
  const { open, tiles } = takesOf(page)
  await open.click()
  await expect(tiles).toHaveCount(4)
  await expect
    .poll(
      () =>
        tiles
          .nth(1)
          .locator("canvas")
          .evaluate((canvas: HTMLCanvasElement) => {
            const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height)
            return new Set(data).size
          }),
      { timeout: 25_000 },
    )
    .toBeGreaterThan(8)
})

test("a take picked by its number plays and trades places with the shot", async ({ page, context, stack }) => {
  covers("film-take")
  const deck = await openFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  await opened(page)
  const { open, view, names } = takesOf(page)
  await open.click()
  const [plays, second, third, fourth] = await names()
  await page.keyboard.press("2")
  await expect(view).toHaveCount(0)
  await expect(page.getByRole("button", { name: filmCopy.pause })).toBeVisible()
  await expect(open).toBeFocused()
  await page.keyboard.press("Home")
  await open.click()
  expect(await names()).toEqual([second, plays, third, fourth])
})

test("the takes not picked are kept, new ones take their place, and undo brings them back", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const deck = await openFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await page.keyboard.press("End")
  await expect(shot(page, "Up close")).toHaveAttribute("aria-current", "true")
  const { open, view, tiles, names } = takesOf(page)
  await open.click()
  const [plays, second, third, fourth] = await names()
  await page.keyboard.press("2")
  await expect(view).toHaveCount(0)
  await open.click()
  await page.getByRole("button", { name: filmCopy.newTakes }).click()
  await expect(tiles.nth(2)).not.toHaveAccessibleName(filmCopy.take(3, third!))
  await expect(tiles.nth(1)).toHaveAccessibleName(filmCopy.take(2, plays!))
  await tiles.first().focus()
  await page.keyboard.press("Backspace")
  await page.keyboard.press("Escape")
  await expect(view).toHaveCount(0)
  await expect(shot(page, "Up close")).toBeVisible()
  await page.getByRole("button", { name: undoCopy.undo }).click()
  await open.click()
  expect(await names()).toEqual([plays, second, third, fourth])
  await page.keyboard.press("Backspace")
  await tiles.nth(2).click()
  await expect(view).toHaveCount(0)
  await open.click()
  expect(await names()).toEqual([third, second, plays, fourth])
  await tempo(page).press("Shift+ArrowDown")
  await expect(tempo(page)).not.toHaveAttribute("aria-valuenow", "120")
  expect(await names()).toEqual([third, second, plays, fourth])
  await page.keyboard.press("Home")
  await expect(shot(page, "Out of the box")).toHaveAttribute("aria-current", "true")
  await expect(view).toHaveCount(0)
})

test("a shot is carried to a new place, copied and deleted, and the playhead stays with it", async ({
  page,
  context,
  stack,
}) => {
  covers("slide-duplicate", "slide-delete", "slide-up", "slide-down")
  const deck = await openFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  await opened(page)
  const tiles = page.locator("[data-film-shot] > button")
  const order = (...wanted: readonly string[]) =>
    expect
      .poll(() => tiles.evaluateAll((all) => all.map((tile) => tile.getAttribute("aria-label"))))
      .toEqual(wanted.map((name, at) => filmCopy.shot(at + 1, name, 4)))
  const [box, close] = ["Out of the box", "Up close"] as const
  await order(box, close)
  const { width } = (await shot(page, box).boundingBox())!

  await drag(page, shot(page, box), width)
  await page.keyboard.press("Escape")
  await page.mouse.up()
  await order(box, close)
  await drag(page, shot(page, box), width)
  await page.mouse.up()
  await order(close, box)
  await expect(shot(page, box)).toHaveAttribute("aria-current", "true")
  await expect(clock(page)).toHaveText(/^0:0(2\.9|3\.0) /)
  await page.keyboard.press("ControlOrMeta+BracketLeft")
  await order(box, close)
  await page.keyboard.press("ControlOrMeta+BracketRight")
  await order(close, box)

  await page.keyboard.press("ControlOrMeta+d")
  await order(close, box, box)
  await expect(tiles.last()).toHaveAttribute("aria-current", "true")
  await expect(clock(page)).toHaveText("0:04.0 / 0:06.0")
  await shot(page, close).click({ button: "right" })
  await page.getByRole("menuitem", { name: slideMenuCopy.moveRight }).click()
  await order(box, close, box)
  await expect(shot(page, close)).toBeFocused()
  await page.getByRole("button", { name: filmCopy.actions }).click()
  await page.getByRole("menuitem", { name: slideMenuCopy.delete }).click()
  await order(box, box)
  await page.keyboard.press("Backspace")
  await order(box)
  await page.keyboard.press("Backspace")
  await expect(page.getByText(slideListCopy.motion.lastSlide)).toBeVisible()
  await order(box)
  for (let undone = 0; undone < 2; undone++) await page.getByRole("button", { name: undoCopy.undo }).click()
  await order(box, close, box)
  await showsGround(page, blue)

  await page.keyboard.press("Tab")
  await tiles.first().focus()
  await page.keyboard.press("Tab")
  await page.keyboard.press("Backspace")
  await order(box, close, box)
  await page.keyboard.press("Tab")
  await expect(shot(page, close)).toBeFocused()
  await expect(shot(page, close)).toHaveAttribute("aria-current", "true")
  await page.keyboard.press("Backspace")
  await order(box, box)
  await expect(tiles.last()).toBeFocused()
  await expect(tiles.last()).toHaveAttribute("aria-current", "true")
})

test("a film says when a photo did not load, and plays once it does", async ({ page, context, stack }) => {
  const { deckRoutes } = await import("../../packages/catalog/src/index.ts")
  const deck = await openFilm(page, context, stack)
  const media = (url: URL) => url.pathname === deckRoutes.media.path
  await page.route(media, (route) => route.abort())
  await page.goto(`/s/${deck}`)
  await expect(page.getByRole("alert")).toContainText(filmCopy.drawing)
  await showsGround(page, blue)
  await page.keyboard.press("End")
  await showsGround(page, green)
  await page.getByRole("button", { name: filmCopy.takes }).click()
  await expect(page.getByRole("group", { name: filmCopy.sideBySide })).toBeVisible()
  await page.unroute(media)
  await page.getByRole("button", { name: filmCopy.retry }).click()
  await opened(page)
  await expect(shot(page, "Up close")).toHaveAttribute("aria-current", "true")
  await showsGround(page, green)
  await expect(page.getByRole("alert")).toHaveCount(0)
})
