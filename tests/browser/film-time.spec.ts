import { expect, type Page } from "@playwright/test"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { filmMomentsCopy } from "../../apps/web/src/copy/film-moments-copy.ts"
import { filmTimeCopy } from "../../apps/web/src/copy/film-time-copy.ts"
import { undoCopy } from "../../apps/web/src/copy/undo-copy.ts"
import { test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { clock, drag, emptyFilm, opened, scripted, shot } from "./film-editor-page"

const film = `const one = insert({ kind: "shot", name: "Garden", beats: 12, ground: "${filmGrounds[0]}" })
const card = insert({ parent: one, kind: "shape", shape: "rect", name: "Card", fill: "${filmGrounds[1]}", box: { x: 160, y: 340, w: 400, h: 400 } })
animate({ target: card, at: 1, for: 1, from: { opacity: 0 } })
animate({ target: card, at: 9, for: 1, to: { x: 1200 } })
const two = insert({ kind: "shot", name: "Last", beats: 4, ground: "${filmGrounds[0]}" })
insert({ parent: two, kind: "shape", shape: "rect", name: "End", fill: "${filmGrounds[1]}", box: { x: 760, y: 340, w: 400, h: 400 } })
const old = insert({ parent: two, kind: "shape", shape: "rect", name: "Old", fill: "${filmGrounds[1]}", box: { x: 0, y: 0, w: 90, h: 90 } })
animate({ target: old, at: 0.5, for: 1, to: { x: 300 } })
update({ target: old, hidden: true })`

const cardStands = (page: Page) =>
  page.locator("[data-film-stage]").evaluate((canvas: HTMLCanvasElement) => {
    const at = (x: number) => canvas.getContext("2d")!.getImageData(canvas.width * x, canvas.height / 2, 1, 1).data
    const [left, right] = [at(0.18), at(0.73)].map(([red, , blue]) => blue! < red! + 60)
    return left === true ? "left" : right === true ? "right" : "nowhere"
  })

test("a person sees what happens in a shot, goes there, and makes it shorter without losing its end", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  await stack.toolBlocks("airdesign_execute", { deck, script: film }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  const button = (name: string) => page.getByRole("button", { name, exact: true })
  const happens = (kind: Parameters<typeof filmMomentsCopy.happens>[0]) =>
    button(filmMomentsCopy.happens(kind, "Card")!)
  await expect(clock(page)).toHaveText("0:00.0 / 0:08.0")
  await happens("moves").click()
  await expect(clock(page)).toHaveText("0:05.0 / 0:08.0")
  await expect.poll(() => cardStands(page)).toBe("right")
  await expect(page.getByRole("navigation", { name: filmCopy.touch.parents }).getByRole("button")).toHaveText(["Card"])
  await happens("comes").click()
  await expect(clock(page)).toHaveText("0:01.0 / 0:08.0")
  await expect.poll(() => cardStands(page)).toBe("left")

  const length = page.getByRole("slider", { name: filmCopy.length("Garden") })
  const { width } = (await shot(page, "Garden").boundingBox())!
  await drag(page, length, -width / 6)
  await expect(length).toHaveAttribute("aria-valuetext", filmTimeCopy.lasts(5))
  await expect(page.getByText(filmTimeCopy.limit)).toBeHidden()
  await page.mouse.up()
  await expect(clock(page)).toHaveText(/ 0:07\.0$/)
  await drag(page, length, -width)
  await expect(page.getByText(filmTimeCopy.limit)).toBeVisible()
  await page.mouse.up()
  const least = Number(await length.getAttribute("aria-valuenow"))
  expect(least).toBeLessThan(6)
  await happens("moves").click()
  await expect(shot(page, "Garden")).toHaveAttribute("aria-current", "true")
  await expect.poll(() => cardStands(page)).toBe("right")

  await length.focus()
  await page.keyboard.press("Home")
  await expect(page.getByText(filmTimeCopy.limit)).toBeVisible()
  await page.keyboard.press("ControlOrMeta+z")
  await expect(page.getByText(filmTimeCopy.limit)).toBeHidden()
  await expect(clock(page)).toHaveText(/ 0:07\.0$/)
  await page.keyboard.press("Home")
  await expect(length).toHaveAttribute("aria-valuenow", String(least))
  stack.aira(scripted("toolu_shorter", { deck, summary: "For phones", script: "get()" }), {
    name: "added-results-grid.sse",
  })
  await page.keyboard.press("Tab")
  await expect(button(filmTimeCopy.askAira)).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(happens("comes")).toBeFocused()
  await expect(page.getByText(filmTimeCopy.limit)).toBeHidden()
  await length.focus()
  await page.keyboard.press("Home")
  await page.keyboard.press("Tab")
  await page.keyboard.press("Enter")
  const wish = filmTimeCopy.shorterShot("Garden", least / 2)
  await expect(page.locator("[data-editor-panel]").getByText(wish)).toBeVisible()

  for (let undone = 0; undone < 2; undone++) await page.getByRole("button", { name: undoCopy.undo }).click()
  await expect(clock(page)).toHaveText(/ 0:08\.0$/)
})

test("one slider behind the total time makes the whole video shorter, in one step to undo", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  await stack.toolBlocks("airdesign_execute", { deck, script: film }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await expect(page.locator("[data-film-line]").first()).toBeAttached()
  await clock(page).getByRole("button").click()
  const slider = page.getByRole("slider", { name: filmTimeCopy.length, exact: true })
  await slider.focus()
  await page.keyboard.press("ArrowLeft")
  await expect(slider).toHaveAttribute("aria-valuetext", filmTimeCopy.lasts(7.75))
  await expect(page.getByText(filmTimeCopy.limit)).toBeHidden()
  await page.keyboard.press("Home")
  await expect(page.getByText(filmTimeCopy.limit)).toBeVisible()
  await page.keyboard.press("ControlOrMeta+z")
  await expect(slider).toHaveAttribute("aria-valuetext", filmTimeCopy.lasts(7.75))
  await page.keyboard.press("Home")
  await page.keyboard.press("Escape")
  await expect(slider).toBeHidden()
  await expect(clock(page)).not.toHaveText(/ 0:07\.7$/)
  for (let undone = 0; undone < 2; undone++) await page.getByRole("button", { name: undoCopy.undo }).click()
  await expect(clock(page)).toHaveText(/ 0:08\.0$/)
})
