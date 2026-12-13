import { expect, type Page } from "@playwright/test"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { presentCopy } from "../../apps/web/src/copy/present-copy"
import { forward, test, type Stack } from "./api-stack"
import { openEditor, savedNode, type Opened } from "./editor-deck"
import { covers } from "./gesture"

test.use({ viewport: { width: 1600, height: 1000 } })

const mod = process.platform === "darwin" ? "Meta" : "Control"

async function placeFigure(stack: Stack, opened: Opened, props: object = {}): Promise<string> {
  const blocks = await stack.toolBlocks(
    "airdesign_execute",
    {
      deck: opened.deck,
      script: `const slide = insert({ kind: "slide" }); insert({ kind: "block", block: "figure", parent: slide,...${JSON.stringify(props)} })`,
    },
    opened.cookie,
  )
  const text = blocks.find((block) => block.type === "text")?.text ?? "{}"
  const figure = (JSON.parse(text) as { result?: string }).result
  if (typeof figure !== "string") throw new Error(text)
  await opened.page.locator('[data-slide-entry="2"]').click()
  await expect(opened.page.locator(`[data-slide-box] [data-node="${figure}"]`)).toBeAttached()
  return figure
}

function edits(page: Page): { count: () => number } {
  let count = 0
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/doom/edit")) count += 1
  })
  return { count: () => count }
}

const cameraOf = async (stack: Stack, opened: Opened, figure: string) =>
  ((await savedNode(stack, opened, figure))?.origin as { props: { camera?: unknown } }).props.camera

test("scrubbing a figure's angle draws it live without writing, writes once on release, and undoes in one step", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const figure = await placeFigure(stack, opened)
  const before = await cameraOf(stack, opened, figure)
  const box = await page.locator(`[data-slide-box] [data-node="${figure}"]`).boundingBox()
  if (box === null) throw new Error("the figure is not painted")
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  const handle = page.locator('[data-figure-row] [data-control="angle"] span').first()
  const at = await handle.boundingBox()
  if (at === null) throw new Error("no angle control")
  const written = edits(page)
  await page.mouse.move(at.x + 4, at.y + at.height / 2)
  await page.mouse.down()
  for (let step = 1; step <= 20; step += 1) await page.mouse.move(at.x + 4 + step * 4, at.y + at.height / 2)
  await expect(page.locator(`[data-figure-live="${figure}"]`)).toHaveCount(1)
  expect(written.count()).toBe(0)
  await page.mouse.up()
  await expect(page.locator("[data-figure-live]")).toHaveCount(0)
  await expect.poll(() => cameraOf(stack, opened, figure)).not.toEqual(before)
  expect(written.count()).toBe(1)
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press(`${mod}+z`)
  await expect.poll(() => cameraOf(stack, opened, figure)).toEqual(before)
})

test("dragging a figure's turn grip turns it live and writes once on release; Alt and an arrow key step it", async ({
  page,
  context,
  stack,
}) => {
  covers("turn", "turn-step", "undo")
  const opened = await openEditor(page, context, stack)
  const figure = await placeFigure(stack, opened)
  const before = await cameraOf(stack, opened, figure)
  const box = await page.locator(`[data-slide-box] [data-node="${figure}"]`).boundingBox()
  if (box === null) throw new Error("the figure is not painted")
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  const grip = await page.locator('[data-grip="turn"]').boundingBox()
  if (grip === null) throw new Error("no turn grip on a selected figure")
  const written = edits(page)
  const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let step = 1; step <= 12; step += 1) await page.mouse.move(x + step * 8, y + step * 2)
  await expect(page.locator(`[data-figure-live="${figure}"]`)).toHaveCount(1)
  expect(written.count()).toBe(0)
  await page.mouse.up()
  await expect(page.locator("[data-figure-live]")).toHaveCount(0)
  await expect.poll(() => cameraOf(stack, opened, figure)).not.toEqual(before)
  expect(written.count()).toBe(1)
  const dragged = await cameraOf(stack, opened, figure)
  const turned = (dragged as { azimuth: number }).azimuth
  await page.keyboard.press("Alt+ArrowLeft")
  await expect
    .poll(async () => ((await cameraOf(stack, opened, figure)) as { azimuth: number }).azimuth)
    .toBe(turned + 15)
  await page.keyboard.press("Alt+ArrowLeft")
  await expect
    .poll(async () => ((await cameraOf(stack, opened, figure)) as { azimuth: number }).azimuth)
    .toBe(turned + 30)
  expect(written.count()).toBeGreaterThan(1)
  await page.keyboard.press(`${mod}+z`)
  await expect
    .poll(async () => ((await cameraOf(stack, opened, figure)) as { azimuth: number }).azimuth)
    .toBe(turned + 15)
  await page.keyboard.press(`${mod}+z`)
  await expect.poll(() => cameraOf(stack, opened, figure)).toEqual(dragged)
  await page.keyboard.press(`${mod}+z`)
  await expect.poll(() => cameraOf(stack, opened, figure)).toEqual(before)
})

test("in present mode a drag turns the figure for this viewer only, and a click still moves on", async ({
  page,
  context,
  stack,
}) => {
  covers("turn", "turn-step")
  const opened = await openEditor(page, context, stack)
  const figure = await placeFigure(stack, opened)
  const before = await cameraOf(stack, opened, figure)
  await page.getByRole("button", { name: presentCopy.present, exact: true }).click()
  const shown = page.locator(`[data-present-show] [data-node="${figure}"]`)
  await expect(shown).toBeVisible()
  const box = await shown.boundingBox()
  if (box === null) throw new Error("the figure is not shown")
  const written = edits(page)
  const [x, y] = [box.x + box.width / 2, box.y + (box.height * 2) / 3]
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let step = 1; step <= 10; step += 1) await page.mouse.move(x + step * 10, y)
  await page.mouse.up()
  await expect(page.locator(`[data-present-show] [data-figure-live="${figure}"]`)).toHaveCount(1)
  await page.keyboard.press("Alt+ArrowRight")
  await expect(page.locator(`[data-present-show] [data-figure-live="${figure}"]`)).toHaveCount(1)
  expect(written.count()).toBe(0)
  expect(await cameraOf(stack, opened, figure)).toEqual(before)
  await expect(page.locator("[data-present-end]")).toHaveCount(0)
  await page.mouse.click(x, y)
  await expect(page.locator("[data-present-end]").first()).toBeVisible()
  await page.keyboard.press("ArrowLeft")
  await page.keyboard.press("ArrowLeft")
  await expect(page.locator("[data-figure-live]")).toHaveCount(0)
})

test("studio draws the new angle on the live canvas and retains the model through undo", async ({
  page,
  context,
  stack,
}) => {
  covers("turn", "undo")
  const opened = await openEditor(page, context, stack)
  const { packageBuild } = await import("../../tooling/shared/package-build.mjs")
  const { testTheme } = await packageBuild(process.cwd(), "@airdesign/doom", "testing/index.js")
  const props = {
    studio: { materials: [{ name: "Metal", color: testTheme.colors.accent1, metalness: 0.8 }] },
    parts: [
      { name: "Collar", material: "Metal", shape: { kind: "cylinder", radius: 6, bore: 2, height: 3, bevel: 0.35 } },
    ],
    camera: { azimuth: 32, elevation: 20 },
  }
  const figure = await placeFigure(stack, opened, props)
  const frame = page.locator(`[data-slide-box] [data-node="${figure}"]`)
  const box = await frame.boundingBox()
  if (!box) throw new Error("no studio drawing")
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  const handle = await page.locator('[data-figure-row] [data-control="angle"] span').first().boundingBox()
  if (!handle) throw new Error("no angle control")
  await page.mouse.move(handle.x + 4, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(handle.x + 50, handle.y + handle.height / 2, { steps: 3 })
  const canvas = page.locator(`canvas[data-figure-live="${figure}"]`)
  await expect(canvas).toBeVisible()
  expect(
    await canvas.evaluate((el: HTMLCanvasElement) =>
      el
        .getContext("2d")!
        .getImageData(0, 0, el.width, el.height)
        .data.some((v) => v !== 0),
    ),
  ).toBe(true)
  await page.mouse.up()
  await expect.poll(() => cameraOf(stack, opened, figure)).not.toEqual(props.camera)
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press(`${mod}+z`)
  await expect.poll(() => cameraOf(stack, opened, figure)).toEqual(props.camera)
  expect((await savedNode(stack, opened, figure))?.origin).toMatchObject({ props })
})

test("a guest watching a figure loads no 3D code until a drag, a failed load says so, and the next drag turns it", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  covers("turn")
  const { presentRoutes } = await import("../../packages/catalog/src/index.ts")
  const opened = await openEditor(page, context, stack)
  const figure = await placeFigure(stack, opened)
  const token = (await stack.post(presentRoutes.link.path, { deck: opened.deck, on: true }, opened.cookie)).json
    .token as string
  const guest = await browser.newContext({
    ...(baseURL === undefined ? {} : { baseURL }),
    viewport: { width: 1600, height: 1000 },
  })
  try {
    const watcher = await guest.newPage()
    await forward(watcher, stack)
    const fetched: string[] = []
    watcher.on("request", (request) => {
      const file = new URL(request.url()).pathname
      if (/\/assets\/block-figure-[\w-]{8}\.js$/.test(file)) fetched.push(file)
    })
    await watcher.goto(`/p/${token}`)
    const at = watcher.locator("[data-present-show] [data-present-slide]")
    await expect(at).toHaveAttribute("data-present-slide", "1")
    await watcher.keyboard.press("ArrowRight")
    await expect(at).toHaveAttribute("data-present-slide", "2")
    const shown = watcher.locator(`[data-present-show] [data-node="${figure}"]`)
    await expect(shown).toBeVisible()
    await watcher.waitForLoadState("networkidle")
    expect(fetched).toEqual([])
    const box = await shown.boundingBox()
    if (box === null) throw new Error("the figure is not shown")
    const [x, y] = [box.x + box.width / 2, box.y + (box.height * 2) / 3]
    const drag = async () => {
      await watcher.mouse.move(x, y)
      await watcher.mouse.down()
      for (let step = 1; step <= 10; step += 1) await watcher.mouse.move(x + step * 10, y)
      await watcher.mouse.up()
    }
    await watcher.route(/\/assets\/block-figure-[\w-]{8}\.js$/, (route) => route.abort())
    await drag()
    await expect(watcher.getByRole("status").filter({ hasText: presentCopy.turnFailed })).toBeVisible()
    await expect(watcher.locator("[data-figure-live]")).toHaveCount(0)
    await watcher.keyboard.press("ArrowLeft")
    await expect(at).toHaveAttribute("data-present-slide", "1")
    await watcher.keyboard.press("ArrowRight")
    await expect(at).toHaveAttribute("data-present-slide", "2")
    await expect(watcher.getByText(presentCopy.turnFailed)).toHaveCount(0)
    await watcher.keyboard.press("Alt+ArrowLeft")
    await expect(watcher.getByRole("status")).toHaveText(presentCopy.turnKeyFailed)
    await watcher.unroute(/\/assets\/block-figure-[\w-]{8}\.js$/)
    await drag()
    await expect(watcher.locator(`[data-present-show] [data-figure-live="${figure}"]`)).toHaveCount(1)
    await expect(watcher.getByRole("status")).toHaveCount(0)
  } finally {
    await guest.close()
  }
})

test("a studio figure seen through a lens keeps its lens, framing and focus through a turn and its undo", async ({
  page,
  context,
  stack,
}) => {
  covers("turn", "undo")
  const opened = await openEditor(page, context, stack)
  const { packageBuild } = await import("../../tooling/shared/package-build.mjs")
  const { testTheme } = await packageBuild(process.cwd(), "@airdesign/doom", "testing/index.js")
  const camera = { azimuth: 32, elevation: 20, lens: 35, target: "Collar", zoom: 0.6, aperture: 2.8, focus: "Collar" }
  const props = {
    studio: {
      materials: [
        { name: "Metal", color: testTheme.colors.accent1, metalness: 0.8 },
        { name: "Paint", color: testTheme.colors.accent5 },
      ],
    },
    parts: [
      { name: "Collar", material: "Metal", shape: { kind: "cylinder", radius: 6, bore: 2, height: 3, bevel: 0.35 } },
      { name: "Post", material: "Paint", at: [0, -20, 0], shape: { kind: "cylinder", radius: 2, height: 12 } },
    ],
    camera,
  }
  const figure = await placeFigure(stack, opened, props)
  const box = await page.locator(`[data-slide-box] [data-node="${figure}"]`).boundingBox()
  if (box === null) throw new Error("the figure is not painted")
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  const grip = await page.locator('[data-grip="turn"]').boundingBox()
  if (grip === null) throw new Error("no turn grip on a selected figure")
  const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let step = 1; step <= 8; step += 1) await page.mouse.move(x + step * 8, y)
  await expect(page.locator(`canvas[data-figure-live="${figure}"]`)).toBeVisible()
  await page.mouse.up()
  await expect
    .poll(async () => ((await cameraOf(stack, opened, figure)) as { azimuth: number }).azimuth)
    .not.toBe(camera.azimuth)
  const turned = (await cameraOf(stack, opened, figure)) as typeof camera
  expect(turned).toEqual({ ...camera, azimuth: turned.azimuth })
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press(`${mod}+z`)
  await expect.poll(() => cameraOf(stack, opened, figure)).toEqual(camera)
})
