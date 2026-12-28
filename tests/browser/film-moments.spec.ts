import { expect } from "@playwright/test"
import { filmMomentsCopy } from "../../apps/web/src/copy/film-moments-copy.ts"
import { undoCopy } from "../../apps/web/src/copy/undo-copy.ts"
import { test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { clock, emptyFilm, holds, opened, shot } from "./film-editor-page"

const film = `const one = insert({ kind: "shot", name: "Garden", beats: 12, ground: "${filmGrounds[0]}" })
const button = insert({ parent: one, kind: "shape", shape: "rect", name: "Sun button", fill: "${filmGrounds[1]}", box: { x: 160, y: 760, w: 400, h: 160 } })
const list = insert({ parent: one, kind: "shape", shape: "rect", name: "Plants", fill: "${filmGrounds[1]}", box: { x: 1200, y: 200, w: 400, h: 600 } })
act({ do: "press", target: button, at: 4 })
animate({ target: list, at: 4.4, for: 1, from: { opacity: 0 } })`

const aroundList = [1000, 200, 600, 600] as const

test("a person pulls a press later, what it opens comes along, and one undo puts all of it back", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1440, height: 800 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  await stack.toolBlocks("airdesign_execute", { deck, script: film }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  const named = (kind: "pressed" | "comes", thing: string) =>
    page.getByRole("button", { name: filmMomentsCopy.happens(kind, thing)!, exact: true })
  const [press, comes] = [named("pressed", "Sun button"), named("comes", "Plants")]
  const leftOf = async (name: ReturnType<typeof named>) => (await name.boundingBox())!.x
  const sign = (words: string) => page.getByRole("status").getByText(words, { exact: true })
  const beat = (await page.locator("[data-film-line]").boundingBox())!.width / 12
  const [pressAt, listAt] = [await leftOf(press), await leftOf(comes)]

  const pull = async (by: number) => {
    const { x, y, height } = (await press.boundingBox())!
    await page.mouse.move(x + 6, y + height / 2)
    await page.mouse.down()
    await page.mouse.move(x + 6 + by, y + height / 2, { steps: 4 })
  }
  const stands = async (by: number) => {
    await expect.poll(async () => Math.abs((await leftOf(comes)) - listAt - by)).toBeLessThan(2)
    await expect.poll(async () => Math.abs((await leftOf(press)) - pressAt - by)).toBeLessThan(2)
  }
  await pull(beat * 2)
  await expect(sign(filmMomentsCopy.moved(1)!)).toBeVisible()
  await expect(clock(page)).toHaveText(/^0:03\.0/)
  await holds(page, aroundList, 0, 0.1)
  await page.keyboard.press("Escape")
  await page.mouse.up()
  await expect(page.getByRole("status").getByText(/later$/u)).toBeHidden()
  await stands(0)

  await pull(beat * 9)
  await expect(sign(filmMomentsCopy.stops.end)).toBeVisible()
  await page.mouse.move(pressAt + 6 + beat * 2, 0)
  await expect(sign(filmMomentsCopy.moved(1)!)).toBeVisible()
  await page.mouse.up()
  await stands(beat * 2)
  await comes.click()
  await holds(page, aroundList, 0.6)

  await page.getByRole("button", { name: undoCopy.undo }).click()
  await stands(0)
  await press.focus()
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("Shift+ArrowRight")
  await stands(beat * 1.25)
  await page.getByRole("button", { name: undoCopy.undo }).click()
  await stands(0)
  await page.reload()
  await opened(page)
  await stands(0)
})

const crossing = `const one = insert({ kind: "shot", name: "Garden", beats: 12, ground: "${filmGrounds[0]}" })
const [gate, plants] = ["Gate", "Plants"].map((name, at) => insert({ parent: one, kind: "shape", shape: "rect", name, fill: "${filmGrounds[1]}", box: { x: 200 + at * 800, y: 200, w: 400, h: 600 } }))
animate({ target: gate, at: 2, for: 4, from: { opacity: 0 } })
animate({ target: plants, at: 3, for: 5, from: { opacity: 0 } })
insert({ kind: "shot", name: "Last", beats: 4, ground: "${filmGrounds[1]}" })`

test("a low window keeps one row for the shot on the stage, names what happens now, and opens under the hand", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1440, height: 720 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  await stack.toolBlocks("airdesign_execute", { deck, script: crossing }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await shot(page, "Garden").focus()
  await page.keyboard.press("Home")
  const line = page.locator("[data-film-line]")
  const named = (thing: string) =>
    line.getByRole("button", { name: filmMomentsCopy.happens("comes", thing)!, exact: true })
  const seen = (thing: string) =>
    named(thing).evaluate((element) => Number(getComputedStyle(element.parentElement!).opacity))
  const topOf = async (thing: string) => (await named(thing).boundingBox())!.y
  const stage = async () => (await page.locator("[data-film-stage]").boundingBox())!.height
  await expect(line).toHaveCount(1)
  await expect.poll(() => seen("Gate")).toBe(0)
  for (let beat = 0; beat < 5; beat++) await page.keyboard.press("ArrowRight")
  await expect.poll(() => seen("Gate")).toBe(1)
  expect(await seen("Plants")).toBe(0)
  expect(await topOf("Plants")).toBe(await topOf("Gate"))

  const [high, gateTop] = [await stage(), await topOf("Gate")]
  const { x, y, width } = (await line.boundingBox())!
  await page.mouse.move(x + (width * 4) / 12, y + 7)
  await expect.poll(() => topOf("Plants")).toBeLessThan(gateTop - 15)
  expect(await topOf("Gate")).toBe(gateTop)
  expect(await stage()).toBe(high)
  await page.mouse.move(x + (width * 6) / 12, (await topOf("Plants")) - 2)
  await expect.poll(() => seen("Plants")).toBe(1)
  await named("Plants").click()
  await page.mouse.move(640, 200)
  await expect.poll(() => topOf("Plants")).toBe(gateTop)

  await expect.poll(() => seen("Plants")).toBe(1)
  await expect.poll(() => seen("Gate")).toBe(0)
  const plants = (await named("Plants").boundingBox())!
  await page.mouse.move(plants.x + plants.width / 2, plants.y + plants.height / 2)
  await expect.poll(() => topOf("Gate")).toBeLessThan(gateTop - 15)
  expect(await topOf("Plants")).toBe(gateTop)
  await page.mouse.click(plants.x + plants.width / 2, plants.y + plants.height / 2)
  await expect(page.locator("form [data-aira-target]")).toHaveText("Plants")
  await named("Gate").click()
  await expect(page.locator("form [data-aira-target]")).toHaveText("Gate")
  expect(await topOf("Gate")).toBeLessThan(gateTop - 15)
  await page.mouse.move(640, 200)
  await expect.poll(() => topOf("Gate")).toBe(gateTop)

  await page.keyboard.press("Escape")
  await expect(page.locator("form [data-aira-target]")).toHaveCount(0)
  await shot(page, "Garden").focus()
  await page.keyboard.press("Home")
  for (let beat = 0; beat < 7; beat++) await page.keyboard.press("ArrowRight")
  await expect.poll(() => seen("Plants")).toBe(1)
  await named("Plants").focus()
  await expect.poll(() => topOf("Gate")).toBeLessThan(gateTop - 15)
  await page.keyboard.press("Enter")
  await page.keyboard.press("Shift+Tab")
  await expect(line.locator(":focus")).toHaveCount(1)
  expect(Math.abs((await topOf("Plants")) - gateTop)).toBeLessThan(3)

  await shot(page, "Last").click()
  await expect(line).toHaveCount(1)
  await expect(named("Gate")).toHaveCount(0)
})
