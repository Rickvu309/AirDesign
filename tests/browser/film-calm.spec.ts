import { expect, type Locator, type Page } from "@playwright/test"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { shortcutCopy } from "../../apps/web/src/copy/shortcut-copy.ts"
import { test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { clock, emptyFilm, opened, shot } from "./film-editor-page"

const script = `
const one = insert({ kind: "shot", name: "Bill", beats: 6, ground: "${filmGrounds[0]}" })
insert({ parent: one, kind: "text", name: "Said", text: "Due today", size: 100, weight: "Bold", box: { x: 200, y: 400, w: 1500, h: 130 } })
const card = insert({ parent: one, kind: "shape", shape: "rect", name: "Card", fill: "${filmGrounds[1]}", box: { x: 300, y: 700, w: 400, h: 200 } })
animate({ target: card, at: 1, for: 1, from: { x: 200 } })
insert({ kind: "shot", name: "Settled", beats: 4, ground: "${filmGrounds[1]}" })
`

const outlined = (page: Page) => page.locator("[data-selection-outline]")
const seen = (thing: Locator) => thing.evaluate((element) => Number(getComputedStyle(element).opacity))
const picked = (page: Page) => page.locator("form [data-aira-target]")

test("a picked thing shows only its frame, and is let go once it was sent or a video is asked for", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  const stage = (await page.locator("[data-film-stage]").boundingBox())!
  const unit = stage.width / 1920
  const pick = async () => {
    await expect(async () => {
      await page.mouse.click(stage.x + 300 * unit, stage.y + 465 * unit)
      await expect(picked(page)).toHaveText("Due today", { timeout: 500 })
    }).toPass()
  }
  await pick()
  const frame = (await outlined(page).boundingBox())!
  expect(frame.width).toBeGreaterThan(350 * unit)
  expect(frame.width).toBeLessThan(700 * unit)
  await expect(page.locator("[data-ask-here]")).toHaveCount(0)
  await expect(page.locator("[data-film-parents]")).toHaveCount(0)

  const label = page.locator("[data-size-label]")
  const corner = [frame.x + frame.width, frame.y + frame.height] as const
  await expect(label).toHaveCount(0)
  await page.mouse.move(...corner)
  await page.mouse.down()
  await page.mouse.move(corner[0] + 40, corner[1] + 10, { steps: 4 })
  await expect(label).toHaveCount(1)
  await page.keyboard.press("Escape")
  await page.mouse.up()
  await expect(label).toHaveCount(0)

  await pick()
  const side = page.locator("[data-editor-panel]")
  stack.aira({ name: "scripted-text.sse", fill: { text: JSON.stringify("Later, then.") } })
  await side.getByRole("textbox").fill("Bring it in later")
  await side.getByRole("textbox").press("Enter")
  await expect(side.getByText("Later, then.")).toBeVisible()
  await expect(outlined(page)).toHaveCount(0)
  await expect(picked(page)).toHaveCount(0)

  await pick()
  await page.getByRole("button", { name: filmCopy.export.action, exact: true }).click()
  await expect(page.getByRole("button", { name: filmCopy.export.make })).toBeVisible()
  await expect(outlined(page)).toHaveCount(0)
  await expect(picked(page)).toHaveCount(0)
})

const spoken = `
const one = insert({ kind: "shot", name: "Bill", beats: 6, ground: "${filmGrounds[0]}" })
insert({ parent: one, kind: "shape", shape: "rect", name: "Card", fill: "${filmGrounds[1]}", box: { x: 1300, y: 300, w: 300, h: 300 } })
const said = insert({ parent: one, kind: "text", name: "Said", text: "Due", size: 100, weight: "Bold", box: { x: 200, y: 400, w: 1500, h: 130 } })
animate({ target: said, at: 1, for: 1, to: { text: "Settled long before today" } })
insert({ kind: "shot", name: "Last", beats: 4, ground: "${filmGrounds[1]}" })
`

test("the frame follows words that change, leaves what stands beside them free, and Delete never takes a shot instead", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  await stack.toolBlocks("airdesign_execute", { deck, script: spoken }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await shot(page, "Bill").focus()
  await page.keyboard.press(shortcutCopy.keyNames.Home)
  for (let beat = 0; beat < 4; beat++) await page.keyboard.press("ArrowRight")
  await expect(clock(page)).toHaveText(/^0:02\.0/)
  const stage = (await page.locator("[data-film-stage]").boundingBox())!
  const unit = stage.width / 1920
  await expect(async () => {
    await page.mouse.click(stage.x + 300 * unit, stage.y + 465 * unit)
    await expect(picked(page)).toHaveText("Settled long before today", { timeout: 500 })
  }).toPass()
  const frame = (await outlined(page).boundingBox())!
  expect(frame.width).toBeGreaterThan(900 * unit)
  await page.mouse.click(stage.x + 1550 * unit, stage.y + 465 * unit)
  await expect(picked(page)).toHaveText("Card")

  await page.locator("[data-film-line]").getByRole("button").first().click()
  await expect(outlined(page)).toHaveCount(1)
  await page.getByRole("button", { name: filmCopy.export.action, exact: true }).click()
  await expect(outlined(page)).toHaveCount(0)
  await page.keyboard.press("Escape")
  await expect(page.getByRole("button", { name: filmCopy.export.make })).toHaveCount(0)
  await page.keyboard.press("Delete")
  await expect(page.locator("[data-film-shot]")).toHaveCount(2)
})

test("the timeline names the shot on the stage and the one under the hand, and is lower in a low window", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await shot(page, "Bill").focus()
  await page.keyboard.press(shortcutCopy.keyNames.Home)
  await expect(clock(page)).toHaveText(/^0:00\.0/)
  const shots = page.locator("[data-film-timeline] ol")
  const name = (words: string) => shots.getByText(words, { exact: true })
  await expect.poll(() => seen(name("Bill"))).toBe(1)
  await expect.poll(() => seen(name("Settled"))).toBe(0)
  await shot(page, "Settled").hover()
  await expect.poll(() => seen(name("Settled"))).toBe(1)
  await expect.poll(() => seen(shot(page, "Settled").locator("> span").first())).toBe(1)
  await page.mouse.move(640, 200)
  await expect.poll(() => seen(name("Settled"))).toBe(0)

  const tall = async (what: string) => (await page.locator(what).boundingBox())!
  const low = (await shots.boundingBox())!.height
  const words = (await page.locator("[data-film-timeline]").getByText(/Card/).first().boundingBox())!
  const line = await tall("[data-film-playhead]")
  expect(line.y + line.height).toBeLessThanOrEqual(words.y)
  await page.setViewportSize({ width: 1280, height: 810 })
  await expect.poll(async () => (await shots.boundingBox())!.height).toBeGreaterThan(low * 1.4)
})

const longer = `
const one = insert({ kind: "shot", name: "Bill", beats: 6, ground: "${filmGrounds[0]}" })
const said = insert({ parent: one, kind: "text", name: "Said", text: "Due", size: 100, weight: "Bold", align: "center", box: { x: 800, y: 400, w: 250, h: 130 } })
insert({ parent: one, kind: "text", name: "Low", text: "Due today", size: 100, weight: "Bold", box: { x: 200, y: 700, w: 1500, h: 130 } })
animate({ target: said, at: 1, for: 1, to: { text: "Settled long before" } })
;({ one })`

test("the frame holds words longer than their box, and stays at a pulled one while Aira adds to the shot", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const made = await stack.toolBlocks("airdesign_execute", { deck, script: longer }, cookie)
  const { one } = JSON.parse(made[0]!.text!).result as { readonly one: string }
  await page.goto(`/s/${deck}`)
  await opened(page)
  await shot(page, "Bill").focus()
  await page.keyboard.press(shortcutCopy.keyNames.Home)
  for (let beat = 0; beat < 4; beat++) await page.keyboard.press("ArrowRight")
  const stage = (await page.locator("[data-film-stage]").boundingBox())!
  const unit = stage.width / 1920
  const pick = async (x: number, y: number, name: string) => {
    await expect(async () => {
      await page.mouse.click(stage.x + x * unit, stage.y + y * unit)
      await expect(picked(page)).toHaveText(name, { timeout: 500 })
    }).toPass()
    return (await outlined(page).boundingBox())!
  }
  const long = await pick(925, 465, "Settled long before")
  expect(long.width).toBeGreaterThan(800 * unit)
  expect(long.height).toBeLessThan(180 * unit)

  const was = await pick(300, 765, "Due today")
  await page.mouse.move(was.x + was.width, was.y + was.height / 2)
  await page.mouse.down()
  await page.mouse.move(was.x + was.width + 20, was.y + was.height / 2, { steps: 4 })
  const near = async (width: number) => {
    const now = (await outlined(page).boundingBox())!
    return Math.abs(now.x - was.x) < 2 && Math.abs(now.width - width) < 3
  }
  await expect.poll(() => near(was.width + 20)).toBe(true)
  const more = `insert({ parent: "${one}", kind: "text", name: "Extra", text: "Extra", size: 60, box: { x: 100, y: 100, w: 300, h: 80 } })`
  await stack.toolBlocks("airdesign_execute", { deck, script: more }, cookie)
  await expect.poll(() => near(was.width + 20)).toBe(true)
  await page.keyboard.press("Escape")
  await page.mouse.up()
  await expect.poll(() => near(was.width)).toBe(true)
  await pick(170, 135, "Extra")
})
