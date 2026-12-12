import { doomRoutes, guestRoutes, presentRoutes, shareRoutes } from "@airdesign/catalog"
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

const lines = (count: number) => {
  const chars = Array.from({ length: count }, () => "a").join("\n")
  return { chars, spans: [], paras: chars.split("\n").map(() => ({})), style: "body", resize: "height", alignV: "top" }
}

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
  JSON.parse((said as { content: { text: string }[] }).content[0]!.text) as Record<string, unknown>

it("opens, shows and edits a deck whose text an older build left past the limits, and never lets it grow", async () => {
  const owner = await stack.person("older")
  const deck = await stack.deckOf(owner)
  const at = (key: string | null) => doom.orderKeyBetween(key as never, null)
  expect(
    await stack.edit(owner, deck, [
      { node: "x:0", prop: "type", value: "shape" },
      { node: "x:0", prop: "parent", value: { id: startIds.slide, at: at(null) } },
      { node: "x:0", prop: "box", value: { x: 10, y: 10, w: 400, h: 60, rotation: 0, flipH: false, flipV: false } },
      { node: "x:0", prop: "text", value: lines(3) },
      { node: "x:1", prop: "type", value: "shape" },
      { node: "x:1", prop: "parent", value: { id: startIds.slide, at: at(at(null)) } },
      { node: "x:1", prop: "box", value: { x: 10, y: 400, w: 400, h: 60, rotation: 0, flipH: false, flipV: false } },
      { node: "x:1", prop: "text", value: lines(2) },
    ] as never),
  ).toMatchObject({ ok: true })
  await stack.admin.query(
    "update deck.doom_node set node = jsonb_set(node, '{text}', $2::jsonb) where deck = $1 and id = 'x:0'",
    [deck, JSON.stringify(lines(3_990))],
  )
  const opened = await stack.post(doomRoutes.open.path, { deck }, owner)
  expect(opened.ok).toBe(true)
  expect((opened.fold.nodes["x:0"].text.paras as unknown[]).length).toBe(3_990)
  const mcp = await mcpOf(owner)
  const run = async (script: string) =>
    answered(await mcp.callTool({ name: "airdesign_execute", arguments: { deck, script } }, { timeout: 120_000 }))
  expect(await run(`get({ target: "${startIds.slide}" }).nodes.length`)).toMatchObject({ ok: true })
  expect(await run(`update({ target: "x:1", text: "Kept short" })`)).toMatchObject({ ok: true })
  expect(await run(`move({ target: "x:0", box: { x: 40, y: 40 } })`)).toMatchObject({ ok: true })
  await mcp.close()
  const link = (await stack.post(presentRoutes.link.path, { deck, on: true }, owner)) as { token?: string }
  expect(
    (await ask(stack.base, "GET", `${presentRoutes.fold.path}?token=${encodeURIComponent(link.token!)}`)).status,
  ).toBe(200)
  await stack.post(shareRoutes.link.path, { deck, access: "everyone", role: "can-view" }, owner)
  expect((await ask(stack.base, "GET", `${guestRoutes.fold.path}?deck=${encodeURIComponent(deck)}`)).status).toBe(200)
  const base = () =>
    stack.post(doomRoutes.open.path, { deck }, owner).then((now) => (now.fold?.revs?.["x:0"]?.text as number) ?? 1)
  expect(
    await stack.edit(owner, deck, [{ node: "x:0", prop: "text", value: lines(3_991), base: await base() }] as never),
  ).toMatchObject({
    ok: false,
    refused: "limit",
    expect: { code: "text-paragraphs", max: doom.limits.paragraphs, has: 3_991 },
  })
  expect(
    await stack.edit(owner, deck, [{ node: "x:0", prop: "text", value: lines(3_990), base: await base() }] as never),
  ).toMatchObject({
    ok: true,
  })
  expect(
    await stack.edit(owner, deck, [{ node: "x:0", prop: "text", value: lines(1_000), base: await base() }] as never),
  ).toMatchObject({
    ok: true,
  })
}, 60_000)
