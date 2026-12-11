import { expect, type Page } from "@playwright/test"
import * as doom from "../../packages/doom/src/index.ts"
import { test, type Stack } from "./api-stack"
import { openEditor, selectedIds, type Opened } from "./editor-deck"

const catalog = () => import("../../packages/catalog/src/index.ts")

test.use({ viewport: { width: 1600, height: 1000 } })

const rows = (south: number, east: number) => [
  ["North", 337],
  ["South", south],
  ["East", east],
]

async function execute(stack: Stack, opened: Opened, script: string): Promise<Record<string, unknown>> {
  const blocks = await stack.toolBlocks("airdesign_execute", { deck: opened.deck, script }, opened.cookie)
  return JSON.parse(blocks.find((block) => block.type === "text")?.text ?? "{}") as Record<string, unknown>
}

async function saved(stack: Stack, opened: Opened) {
  const { doomRoutes } = await catalog()
  return doom.readFold((await stack.post(doomRoutes.open.path, { deck: opened.deck }, opened.cookie)).json.fold)
}

async function charts(stack: Stack, opened: Opened) {
  const fold = await saved(stack, opened)
  if (fold === undefined) return []
  return [...fold.nodes.values()]
    .filter((node) => doom.isLive(node) && doom.propOf(node, "name") === "Bar chart")
    .map((node) => {
      const said = (name: string) =>
        doom.propOf(
          doom.descendantsOf(fold, node.id).find((each) => doom.propOf(each, "name") === `Value: ${name}`),
          "text",
        )?.chars
      const origin = doom.propOf(node, "origin") as { readonly props: { readonly rows: unknown } } | undefined
      return { data: origin?.props.rows ?? null, printed: ["North", "South", "East"].map(said) }
    })
}

async function pick(page: Page, id: string): Promise<void> {
  const box = await page.locator(`[data-slide-box] [data-node="${id}"]`).boundingBox()
  if (box === null) throw new Error(`${id} is not painted`)
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.click(x, y)
  for (let step = 0; step < 4; step += 1) {
    if ((await selectedIds(page)).includes(id)) return
    await page.mouse.dblclick(x, y)
  }
  await expect.poll(() => selectedIds(page)).toEqual([id])
}

test("an undo of a detach made offline never links a chart to its old data under an agent's new numbers, nor a copy made before it sends", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const placed = await execute(
    stack,
    opened,
    `
      insert({ kind: "block", block: "bar", parent: "${opened.slide}", title: "Sales by region", rows: ${JSON.stringify(rows(410, 120))}, box: { x: 700, y: 300, w: 1100, h: 640 } })
    `,
  )
  const chart = placed.result as string
  const fold = (await saved(stack, opened))!
  const [, subtitle] = doom
    .descendantsOf(fold, doom.nodeId(chart))
    .filter((each) => doom.propOf(each, "text") !== undefined)
    .map((each) => each.id)
  if (subtitle === undefined) throw new Error("the chart has no second text")
  const canvas = page.locator("[data-slide-box]")
  await expect(canvas.getByText("410", { exact: true })).toBeVisible()

  let offline = true
  let holding = false
  let release = () => {}
  const sent = new Promise<void>((resolve) => (release = resolve))
  await page.route(
    (url) => url.pathname.startsWith("/doom/"),
    async (route) => {
      const sending = new URL(route.request().url()).pathname === "/doom/edit"
      if (offline) return route.abort("internetdisconnected")
      if (holding && sending) await sent
      return route.fallback()
    },
  )
  await context.setOffline(true)
  await pick(page, subtitle)
  await page.keyboard.press("Delete")
  await expect(page.locator(`[data-slide-box] [data-node="${subtitle}"]`)).toHaveCount(0)
  await page.keyboard.press("ControlOrMeta+z")
  await expect(page.locator(`[data-slide-box] [data-node="${subtitle}"]`)).toBeAttached()

  const changed = await execute(
    stack,
    opened,
    `update({ target: "${chart}", props: { rows: ${JSON.stringify(rows(300, 294))} } })`,
  )
  expect(changed.ok, JSON.stringify(changed)).toBe(true)

  offline = false
  holding = true
  await context.setOffline(false)
  await expect(canvas.getByText("294", { exact: true })).toBeVisible()
  const title = await canvas.getByText("Sales by region", { exact: true }).boundingBox()
  if (title === null) throw new Error("the title is not painted")
  await page.mouse.click(title.x + 8, title.y + title.height / 2)
  await expect.poll(() => selectedIds(page)).toEqual([chart])
  await page.keyboard.press("ControlOrMeta+d")
  await expect.poll(() => canvas.getByText("294", { exact: true }).count()).toBe(2)
  holding = false
  release()

  const followed = { data: rows(300, 294), printed: ["337", "300", "294"] }
  await expect.poll(async () => (await charts(stack, opened)).length).toBe(2)
  await expect
    .poll(async () => (await charts(stack, opened)).filter((each) => each.data !== null))
    .toEqual(expect.arrayContaining([followed]))
  for (const each of await charts(stack, opened))
    expect(each.data === null || doom.sameValue(each, followed), JSON.stringify(each)).toBe(true)
})
