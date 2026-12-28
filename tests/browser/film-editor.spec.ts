import { expect, type Page } from "@playwright/test"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { filmTimeCopy } from "../../apps/web/src/copy/film-time-copy.ts"
import { productCopy } from "../../apps/web/src/copy/product-copy.ts"
import { slideListCopy, slideMenuCopy } from "../../apps/web/src/copy/slide-list-copy.ts"
import { undoCopy } from "../../apps/web/src/copy/undo-copy.ts"
import { test } from "./api-stack"
import { covers } from "./gesture"
import { blue, green, names, openFilm, opened, shot, clock, showsGround, drag } from "./film-editor-page"

test("a film plays shot by shot, and its lengths change under the hand and stay", async ({ page, context, stack }) => {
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
  await showsGround(page, green)

  const length = page.getByRole("slider", { name: filmCopy.length("Out of the box") })
  const { width } = (await shot(page, "Out of the box").boundingBox())!
  await drag(page, length, width / 2)
  await expect(length).toHaveAttribute("aria-valuetext", filmTimeCopy.lasts(6 / 2))
  await page.keyboard.press("Escape")
  await expect(length).toHaveAttribute("aria-valuetext", filmTimeCopy.lasts(4 / 2))
  await page.mouse.up()
  await drag(page, length, width / 2)
  await page.mouse.up()
  await expect(clock(page)).toHaveText("0:03.0 / 0:05.0")
  await page.getByRole("button", { name: undoCopy.undo }).click()
  await expect(length).toHaveAttribute("aria-valuetext", filmTimeCopy.lasts(4 / 2))
  await expect(clock(page)).toHaveText("0:02.0 / 0:04.0")
  await page.getByRole("button", { name: undoCopy.redo }).click()
  await expect(clock(page)).toHaveText("0:03.0 / 0:05.0")
  await expect(page.getByRole("status").filter({ hasText: productCopy.saved })).toBeAttached()

  await page.reload()
  await expect(clock(page)).toHaveText("0:00.0 / 0:05.0")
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

  const length = page.getByRole("slider", { name: filmCopy.length("Up close") })
  await length.focus()
  await page.keyboard.press(" ")
  await expect(pause!).toBeVisible()
  await page.keyboard.press("ArrowDown")
  await expect(clock(page)).toContainText("/ 0:03.5")
  await expect(play!).toBeVisible({ timeout: 15_000 })
  await expect(clock(page)).toHaveText("0:03.4 / 0:03.5")

  await page.getByRole("button", { name: undoCopy.undo }).focus()
  await page.keyboard.press(" ")
  await expect(length).toHaveAttribute("aria-valuetext", filmTimeCopy.lasts(4 / 2))
  await expect(play!).toBeVisible()

  await page.getByRole("button", { name: undoCopy.redo }).click()
  await expect(clock(page)).toContainText("/ 0:03.5")
  await page.keyboard.press(" ")
  await expect(pause!).toBeVisible()
  await expect(length).toHaveAttribute("aria-valuetext", filmTimeCopy.lasts(3 / 2))
})

test("a click on the speaker mutes, resting on it opens volume and music, and it closes when the hand leaves", async ({
  page,
  context,
  stack,
}) => {
  const deck = await openFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  await opened(page)
  const { mute, unmute, volume, music, name } = filmCopy.sound
  const speaker = (label: string) => page.getByRole("button", { name: label, exact: true })
  const panel = page.getByRole("dialog", { name })
  const stage = page.locator("[data-film-stage]")
  const leave = () => stage.hover({ position: { x: 300, y: 20 } })
  await speaker(mute).click()
  await leave()
  await speaker(unmute).hover()
  await expect(panel).toBeVisible()
  await speaker(unmute).click()
  await leave()
  await expect(panel).toBeHidden()

  await speaker(mute).hover()
  await expect(panel).toBeVisible()
  await page.keyboard.press(" ")
  await expect(panel).toBeHidden()
  await page.getByRole("button", { name: filmCopy.pause }).click()
  await speaker(mute).hover()
  await expect(panel).toBeVisible()
  await speaker(mute).click()
  await expect(page.getByRole("slider", { name: volume })).toHaveValue("0")
  await speaker(unmute).click()
  await expect(page.getByRole("slider", { name: volume })).toHaveValue("100")
  await page.getByRole("slider", { name: volume }).fill("40")
  await page.getByRole("switch", { name: music }).click()
  await expect(page.getByRole("switch", { name: music })).not.toBeChecked()
  await leave()
  await expect(panel).toBeHidden()

  await page.getByRole("button", { name: undoCopy.undo }).click()
  await speaker(mute).focus()
  await page.keyboard.press("ArrowUp")
  await expect(page.getByRole("switch", { name: music })).toBeChecked()
  await expect(page.getByRole("slider", { name: volume })).toHaveValue("40")
  await page.keyboard.press("Escape")
  await speaker(mute).press("Enter")
  await page.reload()
  await opened(page)
  await expect(speaker(unmute)).toBeVisible()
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
  for (const name of names) {
    await page.getByRole("slider", { name: filmCopy.length(name) }).focus()
    for (let beats = 4; beats > 1; beats--) await page.keyboard.press("ArrowDown")
  }
  await shot(page, names[0]!).focus()
  await page.keyboard.press("Home")
  await expect(clock(page)).toHaveText("0:00.0 / 0:01.0")
  const { groups, ideas, choice } = filmCopy
  await page.getByRole("button", { name: groups.animate, exact: true }).click()
  await page.getByRole("button", { name: choice(groups.animate, ideas.out) }).click()
  await expect(clock(page)).toHaveText("0:01.9 / 0:02.5", { timeout: 15_000 })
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
  await page.getByRole("button", { name: filmCopy.sound.mute }).hover()
  await page.getByRole("switch", { name: filmCopy.sound.music }).click()
  await expect(page.getByRole("switch", { name: filmCopy.sound.music })).not.toBeChecked()
  await page.locator("[data-film-clock]").hover()
  await expect(page.getByRole("dialog", { name: filmCopy.sound.name })).toBeHidden()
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
      .toEqual(wanted.map((name, at) => filmCopy.shot(at + 1, name, filmTimeCopy.lasts(2))))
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

test("a film's video is asked for by quality and size, runs while the person goes on, and stops when told", async ({
  page,
  context,
  stack,
}) => {
  const words = filmCopy.export
  const deck = await openFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await page.getByRole("button", { name: words.action, exact: true }).click()
  await expect(page.getByRole("radio", { name: words.qualities.best })).toBeChecked()
  await page.getByRole("radio", { name: words.qualities.quick }).click()
  await page.getByRole("radio", { name: words.sizes[720] }).click()
  await page.getByRole("button", { name: words.make }).click()
  await expect(page.getByRole("progressbar", { name: words.making })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("progressbar", { name: words.making })).toHaveCount(0)
  await page.getByRole("button", { name: words.done("0%").split("0%")[0]! }).click()
  await page.getByRole("button", { name: words.stop }).click()
  await expect(page.getByRole("button", { name: words.make })).toBeVisible()
  await expect(page.getByRole("button", { name: words.action, exact: true })).toBeVisible()
})
