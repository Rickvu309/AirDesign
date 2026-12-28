import { readFile } from "node:fs/promises"
import { type Download, expect, type Page } from "@playwright/test"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { filmShapeCopy } from "../../apps/web/src/copy/film-shape-copy.ts"
import { test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { clock, emptyFilm, opened, scripted, shot } from "./film-editor-page"

const film = `const one = insert({ kind: "shot", name: "Words", beats: 4, ground: "${filmGrounds[0]}" })
const card = insert({ parent: one, kind: "shape", shape: "rect", name: "Card", fill: "${filmGrounds[1]}", box: { x: 160, y: 340, w: 400, h: 400 } })
const line = insert({ parent: one, kind: "text", name: "Said", text: "Find any number", size: 120, weight: "Bold", box: { x: 700, y: 440, w: 1100, h: 200 } })
insert({ parent: one, kind: "shape", shape: "rect", name: "Waits", fill: "${filmGrounds[1]}", box: { x: 760, y: 1200, w: 400, h: 300 } })
camera({ shot: one, moves: [{ at: 0, x: 960, y: 540, w: 1920 }] })
const two = insert({ kind: "shot", name: "Last", beats: 2, ground: "${filmGrounds[0]}" })
insert({ parent: two, kind: "shape", shape: "rect", name: "End", fill: "${filmGrounds[1]}", box: { x: 760, y: 340, w: 400, h: 400 } })
;({ card, line })`

const moved = (card: string) => `update({ target: "${card}", box: { x: 90, y: 700, w: 900, h: 340 } })`
const upright = (card: string) => `format({ to: "9:16" })
update({ target: "${card}", box: { x: 90, y: 1200, w: 900, h: 600 } })`

const square = (card: string) => `format({ to: "1:1" })\n${moved(card)}`

const pictured = (page: Page, [x, y]: readonly [number, number]) =>
  page.locator("[data-film-stage]").evaluate(
    (canvas: HTMLCanvasElement, at) => {
      const { width, height } = canvas
      const [red, , blue] = canvas.getContext("2d")!.getImageData(width * at[0], height * at[1], 1, 1).data
      return `${width > height ? "wide" : width < height ? "upright" : "square"} ${blue! > red! + 60 ? "ground" : "card"}`
    },
    [x, y] as const,
  )

test("a person looks at one film in three shapes, and starts one again from the wide one", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const made = await stack.toolBlocks("airdesign_execute", { deck, script: film }, cookie)
  const { card } = JSON.parse(made[0]!.text!).result as { readonly card: string }
  await page.goto(`/s/${deck}`)
  await opened(page)
  const button = (name: string) => page.getByRole("button", { name, exact: true })
  const upper = button(filmShapeCopy.names.tall)
  await expect(button(filmShapeCopy.names.wide)).toHaveAttribute("aria-pressed", "true")
  await expect.poll(() => pictured(page, [0.1, 0.5])).toBe("wide card")

  await upper.click()
  await expect.poll(() => pictured(page, [0.1, 0.5])).toBe("upright card")
  expect(await pictured(page, [0.5, 0.74])).toBe("upright ground")
  const wish = scripted("toolu_upright", { deck, summary: "For phones", script: upright(card) })
  stack.aira(wish, { name: "added-results-grid.sse" })
  await button(filmShapeCopy.askAira("tall")).click()
  await expect(page.locator("[data-editor-panel]").getByText(filmShapeCopy.ask("tall"))).toBeVisible()
  await expect.poll(() => pictured(page, [0.5, 0.8])).toBe("upright card")
  await shot(page, "Last").click()
  await expect(button(filmShapeCopy.askAira("tall"))).toBeVisible()
  await shot(page, "Words").click()
  await page.keyboard.press("Home")
  await button(filmCopy.play).click()
  await expect(clock(page)).not.toHaveText(/^0:00.0/)
  await button(filmCopy.pause).click()

  const length = page.getByRole("slider", { name: filmCopy.length("Words") })
  await length.focus()
  await page.keyboard.press("ArrowRight")
  await expect(length).toHaveAttribute("aria-valuenow", "5")

  await button(filmShapeCopy.names.wide).click()
  await expect.poll(() => pictured(page, [0.1, 0.5])).toBe("wide card")
  await upper.click()
  await button(filmShapeCopy.more("tall")).click()
  await page.getByRole("menuitem", { name: filmShapeCopy.again("wide") }).click()
  await expect.poll(() => pictured(page, [0.5, 0.8])).toBe("upright ground")
  await expect(button(filmShapeCopy.askAira("tall"))).toBeVisible()
  await expect(page.getByText(filmShapeCopy.begun("tall", "wide"))).toBeAttached()

  await button(filmShapeCopy.names.wide).click()
  await stack.toolBlocks("airdesign_execute", { deck, script: square(card) }, cookie)
  await expect(button(filmShapeCopy.names.square)).toHaveAttribute("aria-pressed", "true")
  await expect.poll(() => pictured(page, [0.5, 0.8])).toBe("square card")
})

const pixelsIn = async (file: Download) => {
  const bytes = await readFile(await file.path())
  const at = bytes.indexOf("avc1", bytes.indexOf("stsd")) + 28
  return `${file.suggestedFilename().match(/\w+\.mp4$/)![0]} ${String(bytes.readUInt16BE(at))} ${String(bytes.readUInt16BE(at + 2))}`
}

test("a person exports a video in every format with one press, and gets a file for each", async ({
  page,
  context,
  stack,
}) => {
  const words = filmCopy.export
  await page.emulateMedia({ reducedMotion: "reduce" })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const small = `const one = insert({ kind: "shot", name: "Words", beats: 1, ground: "${filmGrounds[0]}" })
const card = insert({ parent: one, kind: "shape", shape: "rect", name: "Card", fill: "${filmGrounds[1]}", box: { x: 160, y: 340, w: 400, h: 400 } })
;({ card })`
  const made = await stack.toolBlocks("airdesign_execute", { deck, script: small }, cookie)
  const { card } = JSON.parse(made[0]!.text!).result as { readonly card: string }
  for (const script of [upright(card), square(card)])
    await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await page.getByRole("button", { name: words.action, exact: true }).click()
  await page.getByRole("radio", { name: filmShapeCopy.every(["wide", "tall", "square"], "wide") }).click()
  await page.getByRole("radio", { name: words.qualities.quick }).click()
  await page.getByRole("radio", { name: words.sizes[720] }).click()
  const files: Download[] = []
  page.on("download", (file) => files.push(file))
  await page.getByRole("button", { name: filmShapeCopy.make }).click()
  await expect(page.getByText(filmShapeCopy.allMade(3)).first()).toBeVisible()
  await expect(page.getByRole("button", { name: filmShapeCopy.save("square") })).toBeVisible()
  await expect(page.getByRole("button", { name: filmShapeCopy.makeAgain })).toBeVisible()
  await page.getByRole("radio", { name: words.sizes[1080] }).click()
  await expect(page.getByRole("button", { name: filmShapeCopy.make })).toBeVisible()
  await expect.poll(() => files.length).toBe(3)
  expect(await Promise.all(files.map(pixelsIn))).toEqual([
    "wide.mp4 1280 720",
    "upright.mp4 720 1280",
    "square.mp4 720 720",
  ])
  const cover = page.waitForEvent("download")
  await page.getByRole("button", { name: words.cover }).click()
  const drawn = await cover
  expect(drawn.suggestedFilename()).toMatch(/wide\.png$/)
  expect((await readFile(await drawn.path())).readUInt32BE(16)).toBe(1280)
})
