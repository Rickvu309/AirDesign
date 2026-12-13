import { doomRoutes, guestRoutes, presentRoutes, shareRoutes, templateRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, expect, it } from "vitest"

import { startIds } from "./doom/doom-start.js"
import { ask } from "./testing/harness.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack

beforeAll(async () => {
  stack = await sharingStack()
}, 120_000)

afterAll(async () => {
  await stack.close()
}, 60_000)

const depth = 3_000
const chain = 30
const box = { x: 1, y: 1, w: 1800, h: 1000, rotation: 0, flipH: false, flipV: false }

const mcpOf = async (who: Person) => {
  const mcp = new McpClient({ name: "airdesign-test", version: "0.0.0" })
  await mcp.connect(
    new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
      requestInit: { headers: { cookie: who.cookie } },
    }),
  )
  return mcp
}

const answered = (said: unknown) =>
  JSON.parse(
    (said as { content: { type: string; text: string }[] }).content.find((each) => each.type === "text")!.text,
  ) as Record<string, unknown>

async function plantedDeep(owner: Person): Promise<string> {
  const deck = await stack.deckOf(owner)
  const first = doom.orderKeyBetween(null, null)
  for (let top = 0; top < depth; top += chain) {
    const writes: object[] = []
    for (let at = top; at < top + chain; at += 1) {
      const node = `y:${String(at)}`
      const parent = at === top ? startIds.slide : `y:${String(at - 1)}`
      writes.push(
        { node, prop: "type", value: "frame" },
        { node, prop: "parent", value: { id: parent, at: first } },
        { node, prop: "box", value: box },
      )
    }
    expect(await stack.edit(owner, deck, writes as never)).toMatchObject({ ok: true })
  }
  expect(
    await stack.edit(owner, deck, [
      { node: "x:0", prop: "type", value: "shape" },
      { node: "x:0", prop: "parent", value: { id: `y:${String(chain - 1)}`, at: first } },
      { node: "x:0", prop: "box", value: { x: 10, y: 10, w: 400, h: 60, rotation: 0, flipH: false, flipV: false } },
      { node: "x:0", prop: "text", value: doom.textFromMarkdown("Revenue grew", "body") },
    ] as never),
  ).toMatchObject({ ok: true })
  const links = Array.from({ length: depth / chain - 1 }, (_, at) => [
    `y:${String((at + 1) * chain)}`,
    `y:${String((at + 1) * chain - 1)}`,
  ])
  await stack.admin.query(
    `update deck.doom_node set node = jsonb_set(node, '{parent,id}', to_jsonb(link.under)), parent = link.under
     from unnest($2::text[], $3::text[]) as link(id, under) where deck = $1 and deck.doom_node.id = link.id`,
    [deck, links.map((each) => each[0]), links.map((each) => each[1])],
  )
  await stack.admin.query(
    "update deck.doom_node set node = jsonb_set(node, '{parent,id}', to_jsonb($2::text)), parent = $2 where deck = $1 and id = 'x:0'",
    [deck, `y:${String(depth - 1)}`],
  )
  return deck
}

it(`opens, reads, shows and flattens a deck an older build nested ${String(depth)} frames deep`, async () => {
  const owner = await stack.person("deep")
  const deck = await plantedDeep(owner)
  expect((await ask(stack.base, "POST", doomRoutes.open.path, { deck }, owner.cookie)).status).toBe(200)
  const mcp = await mcpOf(owner)
  const run = async (script: string) =>
    answered(await mcp.callTool({ name: "airdesign_execute", arguments: { deck, script } }, { timeout: 300_000 }))
  expect(await run(`get({ target: "${startIds.slide}" }).layers.length > 0`)).toMatchObject({ ok: true, result: true })
  expect(await run(`get({ target: "x:0" }).parent`)).toMatchObject({ ok: true, result: `y:${String(depth - 1)}` })
  expect(await run(`findings({ target: "${startIds.slide}" })`)).toMatchObject({ ok: true })
  expect(await run(`update({ target: "x:0", text: "Kept short" })`)).toMatchObject({ ok: true })
  expect(await run(`move({ target: "x:0", box: { x: 40, y: 40 } })`)).toMatchObject({ ok: true })
  expect(
    await stack.edit(owner, deck, [
      { node: "x:9", prop: "type", value: "frame" },
      { node: "x:9", prop: "parent", value: { id: `y:${String(depth - 1)}`, at: doom.orderKeyBetween(null, null) } },
    ] as never),
  ).toMatchObject({
    ok: false,
    refused: "limit",
    node: "x:9",
    prop: "parent",
    expect: { code: "layer-depth", max: doom.limits.depth, has: depth + 1 },
  })
  expect(await run(`screenshot({ target: "${startIds.slide}" })`)).toMatchObject({ ok: true })
  expect(await run(`move({ target: "y:${String(chain)}", parent: "${startIds.slide}" })`)).toMatchObject({ ok: true })
  await mcp.close()
  const made = await ask(stack.base, "POST", templateRoutes.make.path, { deck, keepImages: false }, owner.cookie)
  expect(made.json).toMatchObject({ ok: false, refusal: "nested" })
  const link = (await stack.post(presentRoutes.link.path, { deck, on: true }, owner)) as { token?: string }
  const shown = await ask(stack.base, "GET", `${presentRoutes.fold.path}?token=${encodeURIComponent(link.token!)}`)
  expect(shown.status).toBe(200)
  await stack.post(shareRoutes.link.path, { deck, access: "everyone", role: "can-view" }, owner)
  expect((await ask(stack.base, "GET", `${guestRoutes.fold.path}?deck=${encodeURIComponent(deck)}`)).status).toBe(200)
}, 600_000)
