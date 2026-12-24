import { expect } from "@playwright/test"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { forward, test } from "./api-stack"
import { openEditor, savedNode } from "./editor-deck"
import {
  cameraOf,
  dragGrip,
  edits,
  mod,
  pictureWaits,
  placeFigure,
  selectFigure,
  studioProps,
  waitingTurn,
} from "./figure-deck"
import { covers } from "./gesture"

test.use({ viewport: { width: 1600, height: 1000 } })

test("turning a studio figure draws it on a worker, so no task holds the page over 50 ms while it is dragged", async ({
  page,
  context,
  stack,
}) => {
  covers("turn")
  const opened = await openEditor(page, context, stack)
  const props = await studioProps()
  const figure = await placeFigure(stack, opened, props)
  const box = await page.locator(`[data-slide-box] [data-node="${figure}"]`).boundingBox()
  if (box === null) throw new Error("the figure is not painted")
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  const grip = await page.locator('[data-grip="turn"]').boundingBox()
  if (grip === null) throw new Error("no turn grip on a selected figure")
  const workers: string[] = []
  page.on("worker", (worker) => workers.push(worker.url()))
  const written = edits(page)
  const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 8, y + 2)
  await page.evaluate(() => {
    const seen: number[] = []
    Object.assign(window, { longTasks: seen })
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) seen.push(entry.duration)
    }).observe({ type: "longtask" })
  })
  for (let step = 2; step <= 12; step += 1) await page.mouse.move(x + step * 8, y + step * 2)
  const canvas = page.locator(`canvas[data-figure-live="${figure}"]`)
  await expect
    .poll(() =>
      canvas.evaluate((el: HTMLCanvasElement) =>
        el
          .getContext("2d")!
          .getImageData(0, 0, el.width, el.height)
          .data.some((v) => v !== 0),
      ),
    )
    .toBe(true)
  const held = await page.evaluate(() => (window as unknown as { longTasks: number[] }).longTasks)
  await page.mouse.up()
  expect(held.filter((ms) => ms > 50)).toEqual([])
  expect(workers.some((url) => url.includes("figure-draw"))).toBe(true)
  await expect.poll(() => cameraOf(stack, opened, figure), { timeout: 30_000 }).not.toEqual(props.camera)
  await expect(page.locator("[data-figure-live]")).toHaveCount(0)
  await expect.poll(() => pictureWaits(stack, opened, figure), { timeout: 30_000 }).toBe(false)
  expect(written.count()).toBe(2)
})

test("an undo pressed the moment a turn is let go takes that turn back, and redo brings it again", async ({
  page,
  context,
  stack,
}) => {
  covers("turn", "undo", "redo")
  const opened = await openEditor(page, context, stack)
  const props = await studioProps()
  const figure = await placeFigure(stack, opened, props)
  const box = await page.locator(`[data-slide-box] [data-node="${figure}"]`).boundingBox()
  if (box === null) throw new Error("the figure is not painted")
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  const grip = await page.locator('[data-grip="turn"]').boundingBox()
  if (grip === null) throw new Error("no turn grip on a selected figure")
  const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2]
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let step = 1; step <= 6; step += 1) await page.mouse.move(x + step * 12, y)
  await page.mouse.up()
  await page.keyboard.press(`${mod}+z`)
  await expect(page.locator("[data-figure-live]")).toHaveCount(0)
  await expect.poll(() => cameraOf(stack, opened, figure)).toEqual(props.camera)
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect.poll(() => cameraOf(stack, opened, figure)).not.toEqual(props.camera)
})

test("undo before a studio print answers takes the turn back and redo restores it", async ({
  page,
  context,
  stack,
}) => {
  covers("turn", "undo", "redo")
  const opened = await openEditor(page, context, stack)
  const props = await studioProps()
  const figure = await placeFigure(stack, opened, props)
  const answer = await waitingTurn(page, figure)
  await page.keyboard.press(`${mod}+z`)
  await answer()
  await expect.poll(() => cameraOf(stack, opened, figure)).toEqual(props.camera)
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect.poll(() => cameraOf(stack, opened, figure)).toEqual({ azimuth: -4, elevation: 20 })
})

test("a later turn in a second tab survives the first tab's delayed print", async ({ page, context, stack }) => {
  covers("turn")
  const opened = await openEditor(page, context, stack)
  const figure = await placeFigure(stack, opened, await studioProps())
  const other = await context.newPage()
  await forward(other, stack)
  await other.goto(page.url())
  await other.locator("[data-editor-ready]").waitFor()
  await other.locator('[data-slide-entry="2"]').click()
  await selectFigure(other, figure)
  await other.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  const angle = other.locator('[data-figure-row] [data-control="angle"] input')
  await expect(angle).toHaveValue(/^32/)
  const answer = await waitingTurn(page, figure)
  await expect(angle).toHaveValue(/^[-−]4/)
  await dragGrip(other, -60)
  const later = { azimuth: 26, elevation: 20 }
  await expect.poll(() => cameraOf(stack, opened, figure), { timeout: 30_000 }).toEqual(later)
  const node = page.locator(`[data-slide-box] [data-node="${figure}"]`)
  const left = () => node.evaluate((element: HTMLElement) => element.style.left)
  const initial = await left()
  await other.keyboard.press("ArrowRight")
  await expect.poll(left).not.toBe(initial)
  await answer()
  const y = (await savedNode(stack, opened, figure))?.box as { y: number }
  await page.keyboard.press("ArrowDown")
  await expect.poll(async () => ((await savedNode(stack, opened, figure))?.box as { y: number }).y).not.toBe(y.y)
  expect(await cameraOf(stack, opened, figure)).toEqual(later)
})

test("undo after a studio turn and a nudge takes the nudge back first", async ({ page, context, stack }) => {
  covers("turn", "undo")
  const opened = await openEditor(page, context, stack)
  const figure = await placeFigure(stack, opened, await studioProps())
  const x = async () => ((await savedNode(stack, opened, figure))?.box as { x: number }).x
  const start = await x()
  const answer = await waitingTurn(page, figure)
  await page.keyboard.press("ArrowRight")
  await expect.poll(x).toBe(start + 1)
  await page.keyboard.press(`${mod}+z`)
  await answer()
  await expect.poll(x).toBe(start)
  expect(await cameraOf(stack, opened, figure)).toEqual({ azimuth: -4, elevation: 20 })
})

test("closing the tab the moment a studio turn is let go keeps the turn, and the next editor draws its picture", async ({
  page,
  context,
  stack,
}) => {
  covers("turn")
  const opened = await openEditor(page, context, stack)
  const figure = await placeFigure(stack, opened, await studioProps())
  const url = page.url()
  await waitingTurn(page, figure)
  await page.close()
  const turned = { azimuth: -4, elevation: 20 }
  const next = await context.newPage()
  await forward(next, stack)
  await next.goto(url)
  await next.locator("[data-editor-ready]").waitFor()
  await expect.poll(() => cameraOf(stack, opened, figure), { timeout: 30_000 }).toEqual(turned)
  await expect.poll(() => pictureWaits(stack, opened, figure), { timeout: 60_000 }).toBe(false)
  expect(await cameraOf(stack, opened, figure)).toEqual(turned)
})
