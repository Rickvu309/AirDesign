import { expect, type Page } from "@playwright/test"
import { blockCopy, editorCopy } from "../../apps/web/src/copy/editor-copy"
import { forward, signInBrowser, test, type Stack } from "./api-stack"
import { accent, landNodes, openEditor, savedNode, selectedIds, spot, type Opened } from "./editor-deck"

test.use({ viewport: { width: 1600, height: 1000 } })

type Placed = { readonly chart: string; readonly bar: string; readonly other: string }

async function execute(stack: Stack, opened: Opened, script: string): Promise<Record<string, unknown>> {
  const blocks = await stack.toolBlocks("airdesign_execute", { deck: opened.deck, script }, opened.cookie)
  return JSON.parse(blocks.find((block) => block.type === "text")?.text ?? "{}") as Record<string, unknown>
}

async function placeBar(stack: Stack, opened: Opened): Promise<Placed> {
  const answer = await execute(
    stack,
    opened,
    `
      const chart = insert({ kind: "block", block: "bar", parent: "${opened.slide}", box: { x: 700, y: 300, w: 1100, h: 640 } })
      const [, plot] = get({ target: chart }).children
      const shapes = get({ target: plot }).children.filter((id) => get({ target: id }).kind === "shape")
      ;[chart, shapes[0], shapes[1]]
    `,
  )
  const [chart, bar, other] = answer.result as [string, string, string]
  await expect(opened.page.locator(`[data-slide-box] [data-node="${bar}"]`)).toBeAttached()
  return { chart, bar, other }
}

async function pickLayer(page: Page, id: string, deep: boolean): Promise<void> {
  const box = await page.locator(`[data-slide-box] [data-node="${id}"]`).boundingBox()
  if (box === null) throw new Error(`${id} is not painted`)
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.click(x, y)
  for (let step = 0; deep && step < 4; step += 1) {
    if ((await selectedIds(page)).includes(id)) return
    await page.mouse.dblclick(x, y)
  }
  if (deep) await expect.poll(() => selectedIds(page)).toEqual([id])
}

async function openDesign(page: Page): Promise<void> {
  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
}

const mark = (page: Page) => page.locator("[data-design-panel] [data-block-mark]")
const notice = (page: Page) => page.getByText(blockCopy.detached("Bar"))
const linked = async (stack: Stack, opened: Opened, chart: string) =>
  (await savedNode(stack, opened, chart))?.origin !== undefined

test("the design panel names the block a selection is inside, and names none for a plain layer", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const { chart, bar } = await placeBar(stack, opened)
  await openDesign(page)
  await landNodes(stack, opened, [
    { id: "t:1", type: "shape", parent: opened.slide, props: { box: spot(100, 800, 200, 120), fills: accent } },
  ])
  await pickLayer(page, chart, false)
  await expect(mark(page)).toHaveAccessibleName(blockCopy.block("Bar"))
  await pickLayer(page, bar, true)
  await expect(page.locator(`[data-design-element="${bar}"]`)).toBeVisible()
  await expect(mark(page)).toHaveAccessibleName(blockCopy.block("Bar"))
  await pickLayer(page, "t:1", false)
  await expect(page.locator(`[data-design-element="t:1"]`)).toBeVisible()
  await expect(mark(page)).toHaveCount(0)
})

test("deleting a layer inside a block detaches it, says so once, and the agent's data change is then refused in the same word", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const { chart, bar, other } = await placeBar(stack, opened)
  await openDesign(page)
  await pickLayer(page, bar, true)
  await expect(mark(page)).toHaveCount(1)
  await page.keyboard.press("Delete")
  await expect(notice(page)).toBeVisible()
  await expect.poll(() => linked(stack, opened, chart)).toBe(false)
  await pickLayer(page, other, true)
  await expect(mark(page)).toHaveCount(0)
  await page.keyboard.press("Delete")
  await expect(notice(page)).toHaveCount(0)
  const refused = await execute(stack, opened, `update({ target: "${chart}", props: { title: "Sales" } })`)
  expect(JSON.stringify(refused)).toContain("detached")
})

test("Undo on the detach notice relinks the block, and the agent's data change redraws it", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const { chart, bar } = await placeBar(stack, opened)
  await openDesign(page)
  await pickLayer(page, bar, true)
  await page.keyboard.press("Delete")
  await expect.poll(() => linked(stack, opened, chart)).toBe(false)
  await page.getByRole("button", { name: blockCopy.undo, exact: true }).click()
  await expect(notice(page)).toHaveCount(0)
  await expect.poll(() => linked(stack, opened, chart)).toBe(true)
  await pickLayer(page, bar, true)
  await expect(mark(page)).toHaveAccessibleName(blockCopy.block("Bar"))
  await execute(stack, opened, `get({ target: "${chart}" })`)
  const changed = await execute(stack, opened, `update({ target: "${chart}", props: { title: "Sales by market" } })`)
  expect(changed.ok, JSON.stringify(changed)).not.toBe(false)
  await expect(page.locator("[data-slide-box]").getByText("Sales by market")).toBeVisible()
})

test("an undo made offline does not link a block again over another tab's resize inside it, so the next data change keeps the resize", async ({
  page,
  context,
  browser,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const { chart, bar, other } = await placeBar(stack, opened)
  await openDesign(page)
  await pickLayer(page, bar, true)
  await page.keyboard.press("Delete")
  await expect.poll(() => linked(stack, opened, chart)).toBe(false)

  const elsewhere = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  await signInBrowser(elsewhere, opened.cookie)
  const tab = await elsewhere.newPage()
  await forward(tab, stack)
  await tab.goto(`/s/${opened.deck}`)
  await tab.locator("[data-editor-ready]").waitFor()
  await expect(tab.locator(`[data-slide-box] [data-node="${bar}"]`)).toHaveCount(0)

  let offline = true
  await page.route(
    (url) => url.pathname.startsWith("/doom/"),
    (route) => (offline ? route.abort("internetdisconnected") : route.fallback()),
  )
  await context.setOffline(true)
  await page.keyboard.press("ControlOrMeta+z")
  await expect(page.locator(`[data-slide-box] [data-node="${bar}"]`)).toBeAttached()

  const layer = async () => {
    const { rev: _rev, ...held } = (await savedNode(stack, opened, other)) ?? {}
    return held
  }
  const was = await layer()
  await pickLayer(tab, other, true)
  const grip = await tab.locator('[data-grip="right"]').boundingBox()
  if (grip === null) throw new Error("no grip")
  await tab.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
  await tab.mouse.down()
  await tab.mouse.move(grip.x + grip.width / 2 + 40, grip.y + grip.height / 2, { steps: 8 })
  await tab.mouse.up()
  await expect.poll(layer).not.toEqual(was)
  const resized = await layer()
  await elsewhere.close()

  offline = false
  await context.setOffline(false)
  await expect.poll(async () => (await savedNode(stack, opened, bar))?.parent ?? null).not.toBeNull()
  expect(await linked(stack, opened, chart)).toBe(false)
  await pickLayer(page, bar, true)
  await expect(mark(page)).toHaveCount(0)
  const refused = await execute(stack, opened, `update({ target: "${chart}", props: { title: "Sales" } })`)
  expect(JSON.stringify(refused)).toContain("detached")
  expect(await layer()).toEqual(resized)
})
