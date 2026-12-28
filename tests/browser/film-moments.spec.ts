import { expect } from "@playwright/test"
import { filmMomentsCopy } from "../../apps/web/src/copy/film-moments-copy.ts"
import { undoCopy } from "../../apps/web/src/copy/undo-copy.ts"
import { test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { clock, emptyFilm, holds, opened } from "./film-editor-page"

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
