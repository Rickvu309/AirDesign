import { expect, type Page } from "@playwright/test"
import { designCopy } from "../../apps/web/src/copy/design-copy"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import * as doom from "../../packages/doom/src/index.ts"
import { forward, test, type Stack } from "./api-stack"
import { openEditor, type Deck, type Opened } from "./editor-deck"

test.use({ viewport: { width: 1600, height: 1000 } })

const blockChunk = /\/assets\/block-([a-z0-9-]+)-[\w-]{8}\.js$/

function blockRequests(page: Page): () => readonly string[] {
  const asked: string[] = []
  page.on("request", (request) => {
    const named = blockChunk.exec(new URL(request.url()).pathname)?.[1]
    if (named !== undefined) asked.push(named)
  })
  return () => [...asked].sort()
}

async function place(stack: Stack, opened: Opened, blocks: readonly string[]): Promise<readonly string[]> {
  const script = blocks
    .map(
      (block) =>
        `insert({ kind: "block", block: "${block}", parent: "${opened.slide}", box: { x: 60, y: 200, w: 1800, h: 680 } })`,
    )
    .join("\n")
  const answer = await stack.toolBlocks(
    "airdesign_execute",
    { deck: opened.deck, script: `${script}\n"placed"` },
    opened.cookie,
  )
  const text = answer.find((block) => block.type === "text")?.text ?? "{}"
  expect(JSON.parse(text) as Record<string, unknown>).toMatchObject({ result: "placed" })
  return blocks
}

async function readFold(stack: Stack, opened: Deck): Promise<doom.Doom> {
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const answer = await stack.post(doomRoutes.open.path, { deck: opened.deck }, opened.cookie)
  const fold = doom.readFold(answer.json.fold)
  if (fold === undefined) throw new Error("No saved deck")
  return fold
}

async function reopen(page: Page, stack: Stack, opened: Opened): Promise<() => readonly string[]> {
  const fresh = await page
    .context()
    .browser()!
    .newContext({ viewport: { width: 1600, height: 1000 } })
  await fresh.addCookies(await page.context().cookies())
  const tab = await fresh.newPage()
  await forward(tab, stack)
  const asked = blockRequests(tab)
  await tab.goto(`/s/${opened.deck}`)
  await tab.locator(`[data-editor-ready="${opened.deck}"]`).waitFor()
  await tab.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  await expect(tab.getByRole("combobox", { name: /^Change theme/ })).toBeEnabled()
  return asked
}

test("opening a deck asks for one chunk per block kind it holds, and an empty deck asks for none", async ({
  page,
  context,
  stack,
}) => {
  const asked = blockRequests(page)
  const opened = await openEditor(page, context, stack)
  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  await expect(page.getByRole("combobox", { name: /^Change theme/ })).toBeEnabled()
  expect(asked()).toEqual([])

  const placed = await place(stack, opened, ["bar", "pie", "agenda"])
  await expect.poll(asked).toEqual([...placed].sort())

  const again = await reopen(page, stack, opened)
  expect(again()).toEqual([...placed].sort())
})

test("a theme switch after an agent places a new kind redraws every block as the full catalog does", async ({
  page,
  context,
  stack,
}) => {
  const { packageBuild } = await import("../../tooling/shared/package-build.mjs")
  const taste: typeof import("../../packages/taste/src/index.ts") = await packageBuild(
    process.cwd(),
    "@airdesign/taste",
  )
  const opened = await openEditor(page, context, stack)
  await place(stack, opened, ["kanban", "progress-bars", "state-machine"])
  await page.reload()
  await page.locator(`[data-editor-ready="${opened.deck}"]`).waitFor()
  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  const asked = blockRequests(page)
  const fourth = await place(stack, opened, ["auth-flow"])
  await expect.poll(asked).toEqual(fourth)

  const before = await readFold(stack, opened)
  const roots = [...before.nodes.values()].filter((node) => doom.propOf(node, "origin") !== undefined)
  expect(roots.map((node) => doom.propOf(node, "origin")!.block).sort()).toEqual([
    "auth-flow",
    "kanban",
    "progress-bars",
    "state-machine",
  ])
  const target = taste.style("technical")!
  let minted = 0
  const expected = doom.intentWrites(before, [{ op: "variables", theme: target.theme }], {
    mint: () => doom.nodeId(`expected:${String((minted += 1))}`),
    placement: taste.placementRules,
    starts: taste.startRules,
  })
  if (doom.isRefusal(expected)) throw new Error(JSON.stringify(expected))
  const inside = (id: doom.NodeId): doom.NodeId | undefined => {
    const node = before.nodes.get(id)
    if (node === undefined) return undefined
    if (doom.propOf(node, "origin") !== undefined) return node.id
    const parent = doom.parentOf(node)
    return parent === undefined || parent === null ? undefined : inside(parent.id)
  }
  const redrawn = new Set(expected.writes.flatMap((write) => inside(write.node) ?? []))
  expect(redrawn.size).toBe(roots.length)

  const picker = page.getByRole("combobox", { name: /^Change theme/ })
  await picker.press("Enter")
  await page.keyboard.type(target.name)
  await page.keyboard.press("Enter")
  await expect.poll(async () => doom.deckOf(await readFold(stack, opened)).theme).toEqual(target.theme)

  const after = await readFold(stack, opened)
  const expectedFold = doom.applyEdit(before, {
    once: "expected",
    author: { kind: "person", id: "expected" },
    writes: expected.writes,
    rev: doom.rev(before.rev + 1),
  })
  if (doom.isRefusal(expectedFold)) throw new Error(JSON.stringify(expectedFold))
  for (const node of new Set(expected.writes.map((write) => write.node)))
    if (before.nodes.has(node)) expect(after.nodes.get(node)).toEqual(expectedFold.nodes.get(node))
  const live = (fold: doom.Doom) => [...fold.nodes.values()].filter((node) => doom.onDeck(fold.nodes, node.id)).length
  expect(live(after)).toBe(live(expectedFold))
})

test("a block that fails to load holds the theme switch with one notice, and the picker recovers when the browser is back online", async ({
  page,
  context,
  stack,
}) => {
  const { packageBuild } = await import("../../tooling/shared/package-build.mjs")
  const taste: typeof import("../../packages/taste/src/index.ts") = await packageBuild(
    process.cwd(),
    "@airdesign/taste",
  )
  const opened = await openEditor(page, context, stack)
  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  const picker = page.getByRole("combobox", { name: /^Change theme/ })
  await expect(picker).toBeEnabled()
  const blocked = /\/assets\/block-kanban-[\w-]{8}\.js$/
  const refused: string[] = []
  await context.route(blocked, async (route) => {
    refused.push(route.request().url())
    await route.abort("internetdisconnected")
  })
  await place(stack, opened, ["kanban"])
  await expect.poll(() => refused.length).toBeGreaterThan(0)
  await expect(picker).toBeEnabled()
  await expect(page.getByText(designCopy.themeBlocksPending)).toHaveCount(0)

  const technical = taste.style("technical")!
  const choose = async () => {
    await picker.press("Enter")
    await page.keyboard.type(technical.name)
    await page.keyboard.press("Enter")
  }
  await choose()
  await expect(page.getByText(designCopy.themeBlocksFailed)).toHaveCount(1)
  expect(doom.deckOf(await readFold(stack, opened)).theme).not.toEqual(technical.theme)

  await context.unroute(blocked)
  const arrived = page.waitForResponse((response) => blocked.test(new URL(response.url()).pathname) && response.ok())
  await context.setOffline(true)
  await context.setOffline(false)
  await arrived
  await expect(picker).toBeEnabled()
  await expect(page.getByText(designCopy.themeBlocksPending)).toHaveCount(0)
  await choose()
  await expect.poll(async () => doom.deckOf(await readFold(stack, opened)).theme).toEqual(technical.theme)
})

test("a theme list already open while a new block loads says the blocks are still loading", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  const picker = page.getByRole("combobox", { name: /^Change theme/ })
  await expect(picker).toBeEnabled()
  const held = /\/assets\/block-kanban-[\w-]{8}\.js$/
  let release = () => {}
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  await context.route(held, async (route) => {
    await released
    await route.continue()
  })
  await picker.press("Enter")
  const list = page.getByRole("listbox")
  await expect(list).toBeVisible()
  await expect(list.getByText(designCopy.themeBlocksPending)).toHaveCount(0)
  await place(stack, opened, ["kanban"])
  await expect(list.getByText(designCopy.themeBlocksPending)).toBeVisible()
  release()
  await expect(list.getByText(designCopy.themeBlocksPending)).toHaveCount(0)
  await expect(list.getByRole("option").first()).toBeEnabled()
})
