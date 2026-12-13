import { expect, type Page } from "@playwright/test"
import * as doom from "../../packages/doom/src/index.ts"
import type { Stack } from "./api-stack"
import { savedNode, type Opened } from "./editor-deck"

export const mod = process.platform === "darwin" ? "Meta" : "Control"

export async function placeFigure(stack: Stack, opened: Opened, props: object = {}): Promise<string> {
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
  if (figure === undefined) throw new Error(text)
  await opened.page.locator('[data-slide-entry="2"]').click()
  await expect(opened.page.locator(`[data-slide-box] [data-node="${figure}"]`)).toBeAttached()
  return figure
}

export function edits(page: Page): { count: () => number } {
  let count = 0
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/doom/edit")) count += 1
  })
  return { count: () => count }
}

export async function studioProps() {
  const { packageBuild } = await import("../../tooling/shared/package-build.mjs")
  const { testTheme } = await packageBuild(process.cwd(), "@airdesign/doom", "testing/index.js")
  return {
    studio: { materials: [{ name: "Metal", color: testTheme.colors.accent1, metalness: 0.8 }] },
    parts: [
      { name: "Collar", material: "Metal", shape: { kind: "cylinder", radius: 6, bore: 2, height: 3, bevel: 0.35 } },
    ],
    camera: { azimuth: 32, elevation: 20 },
  }
}

export const cameraOf = async (stack: Stack, opened: Opened, figure: string) =>
  ((await savedNode(stack, opened, figure))?.origin as { props: { camera?: unknown } }).props.camera

export async function pictureWaits(stack: Stack, opened: Opened, figure: string): Promise<boolean> {
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const answer = await stack.post(doomRoutes.open.path, { deck: opened.deck }, opened.cookie)
  const fold = doom.readFold(answer.json.fold)
  if (fold === undefined) throw new Error("no saved deck")
  const picture = doom.descendantsOf(fold, doom.nodeId(figure)).find((node) => doom.propOf(node, "name") === "Model")
  return (doom.propOf(picture, "fills") ?? []).some((paint) => paint.visible === false)
}

export async function selectFigure(page: Page, figure: string) {
  const box = await page.locator(`[data-slide-box] [data-node="${figure}"]`).boundingBox()
  if (box === null) throw new Error("the figure is not painted")
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.locator('[data-grip="turn"]').waitFor()
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
}

export async function dragGrip(page: Page, by: number) {
  const grip = await page.locator('[data-grip="turn"]').boundingBox()
  if (grip === null) throw new Error("no turn grip on a selected figure")
  const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + by, y, { steps: 6 })
  await page.mouse.up()
}

export async function waitingTurn(page: Page, figure: string) {
  await selectFigure(page, figure)
  const gate = await page.evaluateHandle(() => {
    const send = Worker.prototype.postMessage
    const held: (() => void)[] = []
    Worker.prototype.postMessage = function (
      this: Worker,
      message: unknown,
      options?: StructuredSerializeOptions | Transferable[],
    ) {
      const post = () => Reflect.apply(send, this, [message, options])
      if (Object(message).quality === "print") held.push(post)
      else post()
    }
    return {
      count: () => held.length,
      answer: () => {
        Worker.prototype.postMessage = send
        for (const post of held.splice(0)) post()
      },
    }
  })
  await dragGrip(page, 72)
  expect(await gate.evaluate((print) => print.count())).toBeGreaterThan(0)
  return async () => {
    await gate.evaluate((print) => print.answer())
    await expect(page.locator("[data-figure-live]")).toHaveCount(0, { timeout: 30_000 })
  }
}
