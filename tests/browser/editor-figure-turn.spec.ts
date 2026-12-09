import { expect, type Page } from "@playwright/test"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { test, type Stack } from "./api-stack"
import { openEditor, savedNode, type Opened } from "./editor-deck"

test.use({ viewport: { width: 1600, height: 1000 } })

const mod = process.platform === "darwin" ? "Meta" : "Control"

async function placeFigure(stack: Stack, opened: Opened): Promise<string> {
  const blocks = await stack.toolBlocks(
    "airdesign_execute",
    {
      deck: opened.deck,
      script: `const slide = insert({ kind: "slide" }); insert({ kind: "block", block: "figure", parent: slide })`,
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
  await page.mouse.click(box.x + 20, box.y + 20)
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
