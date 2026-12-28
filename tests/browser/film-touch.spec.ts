import { expect, type Locator, type Page } from "@playwright/test"
import * as doom from "../../packages/doom/src/index.ts"
import { designCopy } from "../../apps/web/src/copy/design-copy.ts"
import { editorCopy } from "../../apps/web/src/copy/editor-copy.ts"
import { fillCopy } from "../../apps/web/src/copy/fill-copy.ts"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { shortcutCopy } from "../../apps/web/src/copy/shortcut-copy.ts"
import { undoCopy } from "../../apps/web/src/copy/undo-copy.ts"
import { test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { clock, emptyFilm, holds, opened, shot } from "./film-editor-page"

const { keyNames } = shortcutCopy
const movesOf = (node: doom.Node) => (node as Partial<doom.Props>).motion?.moves ?? []

const script = `
const one = insert({ kind: "shot", name: "Bill", beats: 6, ground: "${filmGrounds[0]}" })
const frame = insert({ parent: one, kind: "frame", name: "Window", fill: "${filmGrounds[0]}", box: { x: 900, y: 140, w: 860, h: 800 } })
const card = insert({ parent: frame, kind: "shape", shape: "rect", name: "Card", fill: "${filmGrounds[1]}", box: { x: 120, y: 460, w: 400, h: 240 } })
const said = insert({ parent: one, kind: "text", name: "Said", text: "Due today", size: 120, weight: "Bold", box: { x: 100, y: 160, w: 760, h: 170 } })
animate({ target: frame, at: 0, for: 4, feel: "even", from: { x: -160, y: 120, scale: 0.8, rotate: 6 } })
animate({ target: card, at: 0, for: 4, feel: "even", from: { x: 200, scale: 0.7 } })
animate({ target: said, after: card, for: 1, feel: "even", to: { y: 40 } })
const two = insert({ kind: "shot", name: "Paid", beats: 2, ground: "${filmGrounds[1]}" })
const again = insert({ parent: two, kind: "text", name: "Again", text: "Due today", size: 200, weight: "Bold", color: "${filmGrounds[0]}", box: { x: 300, y: 400, w: 1300, h: 280 } })
same({ from: said, to: again })
`

const middle = async (outline: Locator) => {
  const box = (await outline.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

const standsAt = (outline: Locator, at: { readonly x: number; readonly y: number }) =>
  expect
    .poll(async () => {
      const now = await middle(outline)
      return Math.hypot(now.x - at.x, now.y - at.y)
    })
    .toBeLessThan(1.5)

const outlined = (page: Page) => page.locator("[data-selection-outline]")
const parents = (page: Page) => page.locator("[data-film-parents]").getByRole("button")
const picked = (page: Page) => page.locator("form [data-aira-target]")

test("a person clicks a thing in the picture while it is still arriving, and it lands where they drop it", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1200, height: 720 })
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const made = await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  expect(made[0]?.text).toContain('"ok":true')
  await page.goto(`/s/${deck}`)
  await opened(page)
  await shot(page, "Bill").focus()
  await page.keyboard.press(keyNames.Home)
  for (let beat = 0; beat < 2; beat++) await page.keyboard.press("ArrowRight")
  await expect(clock(page)).toHaveText(/^0:01\.0/)

  const stage = (await page.locator("[data-film-stage]").boundingBox())!
  const unit = stage.width / 1920
  const place = (x: number, y: number) => [stage.x + x * unit, stage.y + y * unit] as const
  await expect(async () => {
    await page.mouse.click(...place(1250, 730))
    await expect(outlined(page)).toBeVisible({ timeout: 500 })
  }).toPass()
  await expect(picked(page)).toHaveText("Card")
  await expect(parents(page)).toHaveText([/Window$/u])
  const was = await middle(outlined(page))
  await page.keyboard.down("Control")
  await page.mouse.move(was.x, was.y)
  await page.mouse.down()
  await page.mouse.move(was.x + 60, was.y - 90, { steps: 4 })
  await page.mouse.up()
  await page.keyboard.up("Control")
  const dropped = { x: was.x + 60, y: was.y - 90 }
  await standsAt(outlined(page), dropped)
  const [x, y] = [(dropped.x - stage.x) / unit, (dropped.y - stage.y) / unit]
  await holds(page, [x - 50, y - 25, 100, 50], 0, 0.01)
  await holds(page, [(was.x - stage.x) / unit - 200, y - 25, 400, 50], 0.05)
  await page.getByRole("button", { name: undoCopy.undo }).click()
  await standsAt(outlined(page), was)

  await parents(page).first().click()
  await expect(picked(page)).toHaveText("Window")
  await expect(parents(page)).toHaveCount(0)

  const saved = async () => doom.readFold((await stack.post(doomRoutes.open.path, { deck }, cookie)).json.fold)!
  const words = async () =>
    [...(await saved()).nodes.values()].flatMap((node) => doom.propOf(node, "text")?.chars ?? [])
  await page.mouse.dblclick(...place(300, 245))
  await expect(page.locator("[data-text-editor]")).toBeVisible()
  await page.keyboard.press("ControlOrMeta+a")
  await page.keyboard.type("Paid early")
  await page.keyboard.press("Escape")
  await expect(page.locator("[data-text-editor]")).toHaveCount(0)
  await expect.poll(words).toEqual(["Paid early", "Paid early"])
  await expect(picked(page)).toHaveCount(1)
  await page.getByRole("button", { name: undoCopy.undo }).focus()
  await page.keyboard.press("Enter")
  await expect.poll(words).toEqual(["Due today", "Due today"])
  await expect(page.locator("[data-text-editor]")).toHaveCount(0)
  await page.getByRole("button", { name: undoCopy.redo }).click()
  await expect.poll(words).toEqual(["Paid early", "Paid early"])

  await page.mouse.click(...place(1250, 730))
  await expect(picked(page)).toHaveText("Card")
  await expect(parents(page)).toHaveText([/Window$/u])
  await page.keyboard.press("Backspace")
  await expect(outlined(page)).toHaveCount(0)
  const start = async () =>
    [...(await saved()).nodes.values()]
      .filter((node) => doom.propOf(node, "name") === "Said")
      .map((node) => movesOf(node)[0]!.at)
  await expect.poll(start).toEqual([4])
})

const watched = `
const one = insert({ kind: "shot", name: "Bill", beats: 8, ground: "${filmGrounds[0]}" })
const card = insert({ parent: one, kind: "shape", shape: "rect", name: "Card", fill: "${filmGrounds[1]}", box: { x: 1200, y: 600, w: 400, h: 240 } })
const note = insert({ parent: one, kind: "shape", shape: "rect", name: "Memo", fill: "${filmGrounds[1]}", box: { x: 200, y: 700, w: 300, h: 160 } })
const said = insert({ parent: one, kind: "text", name: "Said", text: "Due", size: 120, weight: "Bold", box: { x: 1100, y: 300, w: 600, h: 170 } })
animate({ target: said, at: 1, for: 1, to: { text: "Settled" } })
animate({ target: card, at: 6, for: 0.5, to: { opacity: 0 } })
camera({ shot: one, moves: [{ at: 0 }, { at: 1, for: 2, see: card, fill: 0.3 }] })
`

test("what a person moves, types and deletes stays true while the camera looks and time passes", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1200, height: 720 })
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const made = await stack.toolBlocks("airdesign_execute", { deck, script: watched }, cookie)
  expect(made[0]?.text).toContain('"ok":true')
  await page.goto(`/s/${deck}`)
  await opened(page)
  const saved = async () => {
    const view = doom.readFold((await stack.post(doomRoutes.open.path, { deck }, cookie)).json.fold)!
    return [...view.nodes.values()].filter((node) => doom.isLive(node))
  }
  const boxes = async () =>
    (await saved()).map((node) => [node.id, doom.propOf(node, "box"), doom.propOf(node, "timing")?.camera])
  const beatFrom = async (from: string, steps: number) => {
    await shot(page, "Bill").focus()
    await page.keyboard.press(from)
    for (let beat = 0; beat < steps; beat++) await page.keyboard.press("ArrowRight")
  }
  await beatFrom(keyNames.Home, 4)
  await expect(clock(page)).toHaveText(/^0:02\.0/)
  const stage = (await page.locator("[data-film-stage]").boundingBox())!
  const [x, y] = [stage.x + stage.width * 0.61, stage.y + stage.height * 0.52]
  await expect(async () => {
    await page.mouse.click(x, y)
    await expect(outlined(page)).toBeVisible({ timeout: 500 })
  }).toPass()
  await expect(picked(page)).toHaveText("Card")
  const [was, before] = [await middle(outlined(page)), await boxes()]
  await page.keyboard.down("Control")
  await page.mouse.move(was.x, was.y)
  await page.mouse.down()
  await page.mouse.move(was.x + 70, was.y - 20, { steps: 4 })
  await page.mouse.up()
  await page.keyboard.up("Control")
  await expect.poll(boxes).not.toEqual(before)
  await standsAt(outlined(page), { x: was.x + 70, y: was.y - 20 })
  await page.keyboard.press("ControlOrMeta+z")
  await expect.poll(boxes).toEqual(before)
  await standsAt(outlined(page), was)

  const editor = page.locator("[data-text-editor]")
  await page.mouse.dblclick(stage.x + stage.width * 0.51, stage.y + stage.height * 0.13)
  await expect(editor).toHaveText("Settled")
  await page.keyboard.press("End")
  await page.keyboard.type(" early")
  await page.getByRole("button", { name: filmCopy.play, exact: true }).click()
  await expect(editor).toHaveCount(0)
  await page.getByRole("button", { name: filmCopy.pause, exact: true }).click()
  const words = async () =>
    (await saved()).flatMap((node) => [
      doom.propOf(node, "text")?.chars ?? [],
      movesOf(node).flatMap(({ to }) => to?.text ?? []),
    ])
  await expect.poll(async () => (await words()).flat()).toEqual(["Due", "Settled early"])

  await beatFrom(keyNames.Home, 0)
  await page.mouse.click(stage.x + (350 * stage.width) / 1920, stage.y + (780 * stage.width) / 1920)
  await expect(picked(page)).toHaveText("Memo")
  await page.keyboard.press("Backspace")
  await expect(outlined(page)).toHaveCount(0)
  await page.keyboard.press("Backspace")
  await expect(shot(page, "Bill")).toBeVisible()

  await page.mouse.click(stage.x + (1400 * stage.width) / 1920, stage.y + (720 * stage.width) / 1920)
  await expect(picked(page)).toHaveText("Card")
  await beatFrom(keyNames.End, 0)
  await expect(outlined(page)).toHaveCount(0)
  await expect(picked(page)).toHaveCount(0)
})

const crowded = `
const one = insert({ kind: "shot", name: "Bill", beats: 4, ground: "${filmGrounds[0]}" })
insert({ parent: one, kind: "text", name: "Title", text: "Due today", size: 100, weight: "Bold", box: { x: 300, y: 400, w: 1000, h: 130 } })
insert({ parent: one, kind: "text", name: "Line", text: "Pay in one tap", size: 60, box: { x: 300, y: 545, w: 1000, h: 90 } })
`

test("the question for Aira stands at the picked thing without covering its neighbour, and colour leads the panel", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1200, height: 720 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  await stack.toolBlocks("airdesign_execute", { deck, script: crowded }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  const ask = page.locator("[data-ask-here]")
  const over = async (x: number, y: number) => {
    const stage = (await page.locator("[data-film-stage]").boundingBox())!
    return [stage.x + (x * stage.width) / 1920, stage.y + (y * stage.width) / 1920] as const
  }
  await expect(async () => {
    await page.mouse.click(...(await over(400, 590)))
    await expect(picked(page)).toHaveText("Pay in one tap", { timeout: 500 })
  }).toPass()
  await expect(ask).toHaveCount(0)
  await page.getByRole("button", { name: editorCopy.sidePanel, exact: true }).click()
  await expect(outlined(page)).toHaveCount(1)
  const apart = async () => {
    const [here, thing] = [(await ask.boundingBox())!, (await outlined(page).boundingBox())!]
    const [above, under] = [thing.y - here.y - here.height, here.y - thing.y - thing.height]
    return { over: above > 4 && above < 40, under: under > 4 && under < 40 }
  }
  await expect(ask).toHaveText(filmCopy.touch.ask)
  await expect.poll(apart).toEqual({ over: false, under: true })
  await page.mouse.dblclick(...(await over(500, 465)))
  await expect(page.locator("[data-text-editor]")).toHaveText("Due today")
  await expect(ask).toHaveCount(0)
  await page.keyboard.press("Escape")
  await expect.poll(apart).toEqual({ over: true, under: false })
  const carry = async (kind: string) => {
    const dataTransfer = await page.evaluateHandle(() => {
      const held = new DataTransfer()
      held.items.add(new File(["x"], "notes.txt", { type: "text/plain" }))
      return held
    })
    await page.locator("[data-film-touch]").dispatchEvent(kind, { dataTransfer })
  }
  await carry("dragover")
  await expect(ask).toBeHidden()
  await expect(ask).toHaveCount(1)
  await carry("dragleave")
  await expect(ask).toBeVisible()

  const was = await middle(outlined(page))
  await page.mouse.move(was.x, was.y)
  await page.mouse.down()
  await expect(ask).toHaveCount(0)
  await page.mouse.move(was.x + 40, was.y - 90, { steps: 3 })
  await page.mouse.up()
  await expect(ask).toBeVisible()

  await page.getByRole("button", { name: editorCopy.sidePanel, exact: true }).click()
  await page.getByRole("button", { name: editorCopy.designPanel, exact: true }).click()
  const sections = page.locator(
    "[data-design-panel] [data-design-section], [data-design-panel] [data-design-alignment]",
  )
  await expect(sections.first()).toHaveAttribute("data-design-section", fillCopy.section)
  await expect(sections.last()).toHaveAttribute("data-design-alignment")
  const opacity = (await page.locator("[data-design-panel]").getByText(designCopy.opacity).boundingBox())!
  const line = [300, 545, 700, 90] as const
  await page.mouse.click(...(await over(400, 590)))
  await expect(outlined(page)).toHaveCount(1)
  await holds(page, line, 0.02)
  await page.mouse.move(opacity.x + 10, opacity.y + opacity.height / 2)
  await page.mouse.down()
  await page.mouse.move(opacity.x - 260, opacity.y + opacity.height / 2, { steps: 4 })
  await holds(page, line, 0, 0.002)
  await page.keyboard.press("Escape")
  await holds(page, line, 0.02)
  await page.mouse.up()
  await ask.press("Enter")
  await expect(page.locator("form [data-aira-target]")).toHaveText("Pay in one tap")
})
