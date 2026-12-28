import { expect, type Page } from "@playwright/test"
import * as doom from "../../packages/doom/src/index.ts"
import { filmShapeCopy } from "../../apps/web/src/copy/film-shape-copy.ts"
import { undoCopy } from "../../apps/web/src/copy/undo-copy.ts"
import { test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { emptyFilm, holds, opened } from "./film-editor-page"

const film = `const one = insert({ kind: "shot", name: "Words", beats: 4, ground: "${filmGrounds[0]}" })
const card = insert({ parent: one, kind: "shape", shape: "rect", name: "Card", fill: "${filmGrounds[1]}", box: { x: 160, y: 340, w: 400, h: 400 } })
;({ card })`

const said = `const one = insert({ kind: "shot", name: "Words", beats: 4, ground: "${filmGrounds[0]}" })
insert({ parent: one, kind: "text", name: "Sum", text: "Send money", size: 160, box: { x: 460, y: 440, w: 1000, h: 200 } })
const card = insert({ parent: one, kind: "shape", shape: "rect", name: "Card", fill: "${filmGrounds[1]}", box: { x: 100, y: 800, w: 200, h: 200 } })
;({ card })`

const outlined = (page: Page) => page.locator("[data-selection-outline]")

test("a person moves a thing in the upright video only, and takes it back to where the wide one has it", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const made = await stack.toolBlocks("airdesign_execute", { deck, script: film }, cookie)
  const { card: target } = JSON.parse(made[0]!.text!).result as { readonly card: string }
  const script = `format({ to: "9:16" })\nupdate({ target: "${target}", box: { x: 90, y: 1200, w: 900, h: 600 } })`
  await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  const button = (name: string) => page.getByRole("button", { name, exact: true })
  await button(filmShapeCopy.names.tall).click()
  const stage = page.locator("[data-film-stage]")
  await expect.poll(async () => (await stage.boundingBox())!.width).toBeLessThan(400)
  const at = async (x: number, y: number) => {
    const { x: left, y: top, width } = (await stage.boundingBox())!
    return [left + (x * width) / 1080, top + (y * width) / 1080] as const
  }
  await expect(async () => {
    await page.mouse.click(...(await at(540, 1500)))
    await expect(outlined(page)).toBeVisible({ timeout: 500 })
  }).toPass()
  await expect(page.getByText(filmShapeCopy.changedIn("tall"))).toBeHidden()
  const card = (await outlined(page).boundingBox())!
  await page.mouse.move(...(await at(540, 1500)))
  await page.mouse.down()
  await page.mouse.move(...(await at(540, 700)), { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => (await outlined(page).boundingBox())!.y).toBeLessThan(card.y - 100)
  await expect(page.getByText(filmShapeCopy.changedIn("tall"))).toBeVisible()
  await page.mouse.click(...(await at(540, 700)))
  await expect(page.getByText(filmShapeCopy.changedIn("tall"))).toBeHidden()

  await button(filmShapeCopy.names.wide).click()
  await holds(page, [200, 380, 320, 320], 0, 0.02)
  await button(filmShapeCopy.names.tall).click()
  await page.getByRole("button", { name: undoCopy.undo }).click()
  const pick = () =>
    expect(async () => {
      await page.mouse.click(...(await at(540, 1500)))
      await expect(outlined(page)).toBeVisible({ timeout: 500 })
    }).toPass()
  await pick()
  await page.keyboard.press("Delete")
  await expect(outlined(page)).toBeHidden()
  await expect(button(filmShapeCopy.goneInAll)).toBeVisible()
  await button(filmShapeCopy.bringBack).click()
  await expect(button(filmShapeCopy.goneInAll)).toBeHidden()
  await pick()
  await page.keyboard.press("Shift+ArrowDown")
  await button(filmShapeCopy.sameAs("wide")).click()
  await expect(button(filmShapeCopy.askAira("tall"))).toBeVisible()
})

test("a person types in the upright video, and moves a thing in every format at once", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1280, height: 720 })
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const made = await stack.toolBlocks("airdesign_execute", { deck, script: said }, cookie)
  const { card } = JSON.parse(made[0]!.text!).result as { readonly card: string }
  const lay = `format({ to: "9:16" })\nupdate({ target: "${card}", box: { x: 90, y: 1500 } })`
  const laid = await stack.toolBlocks("airdesign_execute", { deck, script: lay }, cookie)
  expect(laid[0]?.text).toContain('"ok":true')
  await page.goto(`/s/${deck}`)
  await opened(page)
  const button = (name: string) => page.getByRole("button", { name, exact: true })
  await button(filmShapeCopy.names.tall).click()
  const stage = page.locator("[data-film-stage]")
  await expect.poll(async () => (await stage.boundingBox())!.width).toBeLessThan(400)
  const at = async (x: number, y: number) => {
    const { x: left, y: top, width } = (await stage.boundingBox())!
    return [left + (x * width) / 1080, top + (y * width) / 1080] as const
  }
  const typing = page.locator("[data-text-editor]")
  await expect(async () => {
    await page.mouse.dblclick(...(await at(540, 960)))
    await expect(typing).toBeVisible({ timeout: 500 })
  }).toPass()
  await page.keyboard.press("ControlOrMeta+A")
  await page.keyboard.type("Paid today")
  await page.keyboard.press("Escape")
  await expect(outlined(page)).toBeVisible()
  await page.keyboard.press("Shift+ArrowDown")
  await button(filmShapeCopy.changeInAll).click()
  await expect(button(filmShapeCopy.sameAs("wide"))).toBeHidden()
  await button(filmShapeCopy.names.wide).click()
  await expect(page.locator("[data-film-touch]")).toBeVisible()
  const saved = async () => {
    const view = doom.readFold((await stack.post(doomRoutes.open.path, { deck }, cookie)).json.fold)!
    const line = [...view.nodes.values()].find((node) => doom.propOf(node, "name") === "Sum")
    return [doom.propOf(line, "text")?.chars, Math.round(doom.propOf(line, "box")!.y)]
  }
  await expect.poll(saved).toEqual(["Paid today", 458])
})

test("a line deleted in one format is never offered again after the next change", async ({ page, context, stack }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const made = await stack.toolBlocks("airdesign_execute", { deck, script: said }, cookie)
  const { card } = JSON.parse(made[0]!.text!).result as { readonly card: string }
  const lay = `format({ to: "9:16" })\nupdate({ target: "${card}", box: { x: 90, y: 1500, w: 400, h: 200 } })`
  await stack.toolBlocks("airdesign_execute", { deck, script: lay }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  const button = (name: string) => page.getByRole("button", { name, exact: true })
  await button(filmShapeCopy.names.tall).click()
  const stage = page.locator("[data-film-stage]")
  await expect.poll(async () => (await stage.boundingBox())!.width).toBeLessThan(400)
  const at = async (x: number, y: number) => {
    const { x: left, y: top, width } = (await stage.boundingBox())!
    return [left + (x * width) / 1080, top + (y * width) / 1080] as const
  }
  const gone = page.getByText(filmShapeCopy.goneIn("tall"))
  await expect(async () => {
    await page.mouse.click(...(await at(290, 1600)))
    await expect(outlined(page)).toBeVisible({ timeout: 500 })
  }).toPass()
  await page.keyboard.press("Delete")
  await expect(gone).toBeVisible()
  await expect(async () => {
    await page.mouse.dblclick(...(await at(540, 960)))
    await expect(page.locator("[data-text-editor]")).toBeVisible({ timeout: 500 })
  }).toPass()
  await page.keyboard.press("ControlOrMeta+A")
  await page.keyboard.type("Paid today")
  await page.keyboard.press("Escape")
  await expect(outlined(page)).toBeVisible()
  await expect(page.getByText(filmShapeCopy.changedIn("tall"))).toBeHidden()
  await page.keyboard.press("Escape")
  await expect(outlined(page)).toBeHidden()
  await expect(gone).toBeHidden()
  await expect(button(filmShapeCopy.goneInAll)).toBeHidden()
})

const upright = `variables({ size: { w: 1080, h: 1920 } })
const one = insert({ kind: "shot", name: "Words", beats: 4, ground: "${filmGrounds[0]}" })
const line = insert({ parent: one, kind: "text", name: "Sum", text: "Send money", size: 90, box: { x: 60, y: 300, w: 960, h: 120 } })
const card = insert({ parent: one, kind: "shape", shape: "rect", name: "Card", fill: "${filmGrounds[1]}", box: { x: 40, y: 480, w: 1000, h: 1100 } })
;({ line, card })`

test("a move that would hide a line in another format is not made there, and Aira can be asked", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const made = await stack.toolBlocks("airdesign_execute", { deck, script: upright }, cookie)
  const { line, card } = JSON.parse(made[0]!.text!).result as { readonly line: string; readonly card: string }
  const lay = `format({ to: "16:9" })
update({ target: "${line}", box: { x: 100, y: 300, w: 800, h: 120 } })
update({ target: "${card}", box: { x: 1000, y: 60, w: 840, h: 960 } })`
  await stack.toolBlocks("airdesign_execute", { deck, script: lay }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  const button = (name: string) => page.getByRole("button", { name, exact: true })
  await button(filmShapeCopy.names.wide).click()
  const stage = page.locator("[data-film-stage]")
  await expect.poll(async () => (await stage.boundingBox())!.width).toBeGreaterThan(500)
  await expect(async () => {
    const { x, y, width } = (await stage.boundingBox())!
    await page.mouse.click(x + (250 * width) / 1920, y + (350 * width) / 1920)
    await expect(outlined(page)).toBeVisible({ timeout: 500 })
  }).toPass()
  for (let press = 0; press < 20; press += 1) await page.keyboard.press("Shift+ArrowDown")
  await button(filmShapeCopy.changeInAll).click()
  await expect(page.getByText(filmShapeCopy.lostIn.hidden("tall"))).toBeVisible()
  stack.aira({ name: "added-results-grid.sse" })
  await button(filmShapeCopy.fitThere).click()
  const asked = filmShapeCopy.askPlace(["Send money"], ["tall"], "wide")
  await expect(page.locator("[data-editor-panel]").getByText(asked)).toBeVisible()
  await expect(button(filmShapeCopy.changeInAll)).toBeHidden()
})

test("a click in a format nobody laid out offers to have Aira fit it, right there", async ({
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
  await page.getByRole("button", { name: filmShapeCopy.names.tall, exact: true }).click()
  const stage = page.locator("[data-film-stage]")
  await expect.poll(async () => (await stage.boundingBox())!.width).toBeLessThan(400)
  const { x, y, width, height } = (await stage.boundingBox())!
  const [left, top] = [x + width / 2, y + height / 2]
  const here = page.locator("[data-fit-here]").getByRole("button", { name: filmShapeCopy.askAira("tall") })
  await page.mouse.click(left, top)
  await expect(here).toBeVisible()
  const box = (await here.boundingBox())!
  expect(Math.abs(box.x + box.width / 2 - left)).toBeLessThan(2)
  expect(box.y - top).toBeGreaterThan(0)
  expect(box.y - top).toBeLessThan(30)
  await page.keyboard.press("Escape")
  await expect(here).toBeHidden()
  await page.mouse.click(left, top)
  await page.mouse.click(x - 60, top)
  await expect(here).toBeHidden()
  await page.mouse.click(left, top)
  stack.aira({ name: "added-results-grid.sse" })
  await here.click()
  await expect(here).toBeHidden()
  await expect(page.locator("[data-editor-panel]").getByText(filmShapeCopy.ask("tall"))).toBeVisible()
})
