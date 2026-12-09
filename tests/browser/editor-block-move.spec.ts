import { expect, type Page } from "@playwright/test"
import { designCopy } from "../../apps/web/src/copy/design-copy"
import { editorCopy, refusalCopy } from "../../apps/web/src/copy/editor-copy"
import { shortcutCopy } from "../../apps/web/src/copy/shortcut-copy"
import * as doom from "../../packages/doom/src/index.ts"
import { forward, test, type Stack } from "./api-stack"
import { openEditor, savedNode, selectedIds, type Opened } from "./editor-deck"

test.use({ viewport: { width: 1600, height: 1000 } })

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

async function placeFigure(stack: Stack, opened: Opened): Promise<string> {
  const blocks = await stack.toolBlocks(
    "airdesign_execute",
    {
      deck: opened.deck,
      script: `insert({ kind: "block", block: "figure", parent: "${opened.slide}", box: { x: 120, y: 280, w: 960, h: 680 } })`,
    },
    opened.cookie,
  )
  const answer = JSON.parse(blocks.find((block) => block.type === "text")?.text ?? "{}") as { result?: string }
  if (typeof answer.result !== "string") throw new Error(JSON.stringify(answer))
  await expect(opened.page.locator(`[data-slide-box] [data-node="${answer.result}"]`)).toBeAttached()
  return answer.result
}

async function savedBox(stack: Stack, opened: Opened, id: string): Promise<Box> {
  const node = await savedNode(stack, opened, id)
  const box = doom.propOf(node as unknown as doom.Node, "box")
  if (box === undefined) throw new Error(`${id} has no saved box`)
  return box
}

async function titleOf(stack: Stack, opened: Opened): Promise<string> {
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const answer = await stack.post(doomRoutes.open.path, { deck: opened.deck }, opened.cookie)
  const fold = doom.readFold(answer.json.fold)
  const title = doom
    .childrenOf(fold!, doom.nodeId(opened.slide))
    .find((node) => doom.propOf(node, "name") === editorCopy.textStyles.title)
  if (title === undefined) throw new Error("the slide has no title")
  return title.id
}

const onDrawing = (box: { x: number; y: number; width: number; height: number }) => ({
  x: box.x + box.width / 2,
  y: box.y + box.height * 0.8,
})

async function pick(page: Page, id: string, { adding = false, drawing = false } = {}): Promise<void> {
  const box = await page.locator(`[data-slide-box] [data-node="${id}"]`).boundingBox()
  if (box === null) throw new Error(`${id} is not painted`)
  if (adding) await page.keyboard.down(shortcutCopy.chord.other.shift)
  const at = drawing ? onDrawing(box) : { x: box.x + box.width / 2, y: box.y + 8 }
  await page.mouse.click(at.x, at.y)
  if (adding) await page.keyboard.up(shortcutCopy.chord.other.shift)
  else await expect.poll(() => selectedIds(page)).toEqual([id])
}

async function dragFrom(page: Page, from: { x: number; y: number }, by: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 8 })
  await page.mouse.up()
}

async function gripCentre(page: Page, grip: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(`[data-grip="${grip}"]`).first().boundingBox()
  if (box === null) throw new Error(`no ${grip} grip`)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

const figureChunk = /\/assets\/block-figure-[\w-]{8}\.js$/

const saved = (page: Page) => expect(page.locator('[data-save-status="saved"]').first()).toBeAttached()

test("a person moves and resizes a figure an agent drew after the deck opened, alone or with other layers, and undo and redo take each back", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const figure = await placeFigure(stack, opened)
  const placed = await savedBox(stack, opened, figure)
  const title = await titleOf(stack, opened)
  await pick(page, title)
  await pick(page, figure, { adding: true, drawing: true })
  await expect.poll(() => selectedIds(page).then((ids) => [...ids].sort())).toEqual([figure, title].sort())

  await page.keyboard.press("ArrowRight")
  await expect.poll(() => savedBox(stack, opened, figure).then((box) => box.x)).toBe(placed.x + 1)
  await pick(page, figure, { drawing: true })

  const painted = await page.locator(`[data-slide-box] [data-node="${figure}"]`).boundingBox()
  if (painted === null) throw new Error("the figure is not painted")
  await dragFrom(page, onDrawing(painted), { x: 40, y: 30 })
  await expect
    .poll(() => savedBox(stack, opened, figure).then((box) => box.y > placed.y && box.x > placed.x + 1))
    .toBe(true)
  const moved = await savedBox(stack, opened, figure)

  await dragFrom(page, await gripCentre(page, "bottom-right"), { x: -160, y: -120 })
  await expect.poll(() => savedBox(stack, opened, figure).then((box) => box.w < moved.w)).toBe(true)
  const resized = await savedBox(stack, opened, figure)
  expect(resized).toMatchObject({ x: moved.x, y: moved.y })
  await saved(page)

  await page.keyboard.press("ControlOrMeta+z")
  await expect.poll(() => savedBox(stack, opened, figure).then((box) => box.w)).toBe(moved.w)
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect.poll(() => savedBox(stack, opened, figure).then((box) => box.w)).toBe(resized.w)
  await expect(page.getByText(refusalCopy.refused)).toHaveCount(0)
})

test("a deck opened while a figure's code is still on its way moves the figure at once, and a resize waits for the code with a notice", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const figure = await placeFigure(stack, opened)
  const placed = await savedBox(stack, opened, figure)

  const later = await page
    .context()
    .browser()!
    .newContext({ viewport: { width: 1600, height: 1000 } })
  await later.addCookies(await page.context().cookies())
  const tab = await later.newPage()
  await forward(tab, stack)
  let release = () => {}
  const arrived = new Promise<void>((done) => {
    release = done
  })
  await tab.route(figureChunk, async (route) => {
    await arrived
    await route.continue()
  })
  await tab.goto(`/s/${opened.deck}`)
  await tab.locator(`[data-editor-ready="${opened.deck}"]`).waitFor()
  const title = await titleOf(stack, opened)
  await pick(tab, title)
  await pick(tab, figure, { adding: true, drawing: true })
  await tab.keyboard.press("ArrowRight")
  await expect.poll(() => savedBox(stack, opened, figure).then((box) => box.x)).toBe(placed.x + 1)

  await pick(tab, figure, { drawing: true })
  await dragFrom(tab, await gripCentre(tab, "bottom-right"), { x: -160, y: -120 })
  await expect(tab.getByText(designCopy.themeBlocksPending)).toBeVisible()
  expect((await savedBox(stack, opened, figure)).w).toBe(placed.w)

  const loaded = tab.waitForResponse(figureChunk)
  release()
  await (await loaded).finished()
  await dragFrom(tab, await gripCentre(tab, "bottom-right"), { x: -160, y: -120 })
  await expect.poll(() => savedBox(stack, opened, figure).then((box) => box.w)).toBeLessThan(placed.w)
  await later.close()
})
