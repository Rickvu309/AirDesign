import { expect, type Page } from "@playwright/test"
import * as doom from "../../packages/doom/src/index.ts"
import { forward, test, type Stack } from "./api-stack"
import { openEditor, serveOriginals, type Opened } from "./editor-deck"
import { dragGrip, mod, placeFigure, selectFigure, studioProps } from "./figure-deck"
import { covers } from "./gesture"

test.use({ viewport: { width: 1600, height: 1000 } })

const stored = /^[0-9a-f]{64}$/

async function savedPicture(stack: Stack, opened: Opened, figure: string): Promise<string | undefined> {
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const answer = await stack.post(doomRoutes.open.path, { deck: opened.deck }, opened.cookie)
  const fold = doom.readFold(answer.json.fold)
  if (fold === undefined) throw new Error("no saved deck")
  const picture = doom.descendantsOf(fold, doom.nodeId(figure)).find((node) => doom.propOf(node, "name") === "Model")
  const [paint] = doom.propOf(picture, "fills") ?? []
  return paint?.kind === "image" && paint.visible !== false ? paint.asset : undefined
}

const painted = (page: Page, figure: string) =>
  page
    .locator(`[data-slide-box] [data-node="${figure}"] [data-paint="image"]`)
    .evaluate((paint) => getComputedStyle(paint).backgroundImage)

const editSizes = (page: Page) => {
  const sizes: number[] = []
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/doom/edit")) sizes.push(request.postData()?.length ?? 0)
  })
  return sizes
}

async function blankFrames(page: Page, figure: string): Promise<() => Promise<readonly string[]>> {
  const seen = await page.evaluateHandle((id) => {
    const blanks: string[] = []
    const look = () => {
      const paint = document.querySelector(`[data-slide-box] [data-node="${id}"] [data-paint="image"]`)
      const live = document.querySelector(`[data-figure-live="${id}"]`)
      const shown = paint !== null && getComputedStyle(paint).backgroundImage.includes("blob:")
      if (live === null && !shown) blanks.push(paint === null ? "no picture" : "no address")
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
    return blanks
  }, figure)
  return () => seen.evaluate((blanks) => blanks)
}

test("a turned figure saves its new picture as a file, never goes blank, and undo, redo, another tab and a resize keep it", async ({
  page,
  context,
  stack,
}) => {
  covers("turn", "undo", "redo")
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  const figure = await placeFigure(stack, opened, await studioProps())
  const first = await savedPicture(stack, opened, figure)
  expect(first).toMatch(stored)
  await expect.poll(() => painted(page, figure)).toContain("blob:")
  const sent = editSizes(page)
  await selectFigure(page, figure)
  const blanks = await blankFrames(page, figure)
  await dragGrip(page, 72)
  await expect.poll(() => savedPicture(stack, opened, figure), { timeout: 30_000 }).not.toBe(first)
  await expect.poll(() => savedPicture(stack, opened, figure), { timeout: 30_000 }).toMatch(stored)
  const second = await savedPicture(stack, opened, figure)
  await expect(page.locator("[data-figure-live]")).toHaveCount(0)
  expect(await blanks()).toEqual([])
  expect(Math.max(...sent)).toBeLessThan(20_000)

  await page.keyboard.press(`${mod}+z`)
  await expect.poll(() => savedPicture(stack, opened, figure), { timeout: 30_000 }).toBe(first)
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect.poll(() => savedPicture(stack, opened, figure), { timeout: 30_000 }).toBe(second)

  const other = await context.newPage()
  await forward(other, stack)
  await serveOriginals(other, stack.originals)
  await other.goto(page.url())
  await other.locator("[data-editor-ready]").waitFor()
  await other.locator('[data-slide-entry="2"]').click()
  await expect.poll(() => painted(other, figure)).toContain("blob:")

  const resized = editSizes(other)
  await selectFigure(other, figure)
  const box = await other.locator(`[data-slide-box] [data-node="${figure}"]`).boundingBox()
  if (box === null) throw new Error("the figure is not painted")
  await other.mouse.move(box.x + box.width, box.y + box.height)
  await other.mouse.down()
  await other.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.8, { steps: 5 })
  await other.mouse.up()
  await expect.poll(() => resized.length).toBeGreaterThan(0)
  await expect
    .poll(async () => (await other.locator(`[data-slide-box] [data-node="${figure}"]`).boundingBox())?.width)
    .toBeLessThan(box.width * 0.95)
  expect(Math.max(...resized)).toBeLessThan(20_000)
  expect(await savedPicture(stack, opened, figure)).toMatch(stored)
})

test("a turn whose picture cannot be uploaded still saves the picture inside the edit", async ({
  page,
  context,
  stack,
}) => {
  covers("turn")
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  const figure = await placeFigure(stack, opened, await studioProps())
  await page.route(
    (url) => url.pathname.endsWith("/decks/media/upload"),
    (route) => route.abort("internetdisconnected"),
  )
  await selectFigure(page, figure)
  await dragGrip(page, 72)
  await expect.poll(() => savedPicture(stack, opened, figure), { timeout: 30_000 }).toMatch(/^data:image\/png;base64,/)
  await expect(page.locator("[data-figure-live]")).toHaveCount(0)
  expect(await painted(page, figure)).toMatch(/blob:|data:/)
})

test("a figure an agent turns keeps its picture on a watcher's screen until the new file has arrived", async ({
  page,
  context,
  stack,
}) => {
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  const figure = await placeFigure(stack, opened, await studioProps())
  await expect.poll(() => painted(page, figure)).toContain("blob:")
  const [first, shown] = [await savedPicture(stack, opened, figure), await painted(page, figure)]
  const blanks = await blankFrames(page, figure)
  await stack.toolBlocks(
    "airdesign_execute",
    {
      deck: opened.deck,
      script: `update({ target: "${figure}", props: { camera: { azimuth: 80, elevation: 30 } } })`,
    },
    opened.cookie,
  )
  expect(await savedPicture(stack, opened, figure)).not.toBe(first)
  await expect.poll(() => painted(page, figure)).not.toBe(shown)
  expect(await painted(page, figure)).toContain("blob:")
  expect(await blanks()).toEqual([])
})
