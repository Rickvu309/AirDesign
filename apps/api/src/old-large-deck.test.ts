import { doomRoutes, formatHeaders, guestRoutes, presentRoutes, shareRoutes, templateRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, expect, it } from "vitest"

import { ask } from "./testing/harness.js"
import { plant, textsOf } from "./testing/limits-grid/grid-corners.js"
import { type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack

beforeAll(async () => {
  stack = await sharingStack()
}, 120_000)

afterAll(async () => {
  await stack.close()
}, 60_000)

const megabytes = Math.round(doom.limits.deckBytes / 1_000_000)
const answered = (said: unknown) =>
  JSON.parse((said as { content: { text: string }[] }).content[0]!.text) as Record<string, unknown>

it("opens a deck an older build left past the layer limit and lets it be edited down, and refuses whole-deck work on it with words", async () => {
  const owner = await stack.person("older")
  const texts = Math.ceil((1.1 * doom.limits.deckBytes) / 17_000)
  const planted = await plant(stack, owner, { name: "older", shape: "lines", texts, perSlide: 100, per: 10 })
  expect(planted.texts).toBe(texts)
  const { deck } = planted
  await stack.post(presentRoutes.link.path, { deck, on: true }, owner)
  await stack.post(shareRoutes.link.path, { deck, access: "everyone", role: "can-view" }, owner)
  const template = await ask(stack.base, "POST", templateRoutes.make.path, { deck, keepImages: false }, owner.cookie)
  const { template: id, deck: drafted } = (template.json as { template: { template: string; deck: string } }).template
  const published = await ask(stack.base, "POST", templateRoutes.publish.path, { template: id }, owner.cookie)
  expect(published.json).toMatchObject({ ok: true })
  const used = await ask(stack.base, "POST", templateRoutes.use.path, { template: id }, owner.cookie)
  expect(used.json).toMatchObject({ ok: true })
  await stack.admin.query(`set deck.size_limit = '${String(4 * doom.limits.deckBytes)}'`)
  for (const older of [deck, drafted]) {
    await stack.admin.query(
      `update deck.doom_node set node = jsonb_set(node, '{text}', $2::jsonb) where deck = $1 and node ? 'text'`,
      [older, JSON.stringify(textsOf.styled())],
    )
    await stack.admin.query("update deck.doom set size = null where id = $1", [older])
  }
  await stack.admin.query(
    "update deck.template set published_fold = jsonb_set(published_fold, '{older}', to_jsonb(repeat('a', $2))) where id = $1",
    [id, doom.limits.deckBytes],
  )
  const republished = await ask(stack.base, "POST", templateRoutes.publish.path, { template: id }, owner.cookie)
  expect(republished.json).toMatchObject({ ok: false, refusal: "large" })
  const reused = await ask(stack.base, "POST", templateRoutes.use.path, { template: id }, owner.cookie)
  expect(reused.json).toMatchObject({ ok: false, refusal: "large" })
  const opened = await ask(stack.base, "POST", doomRoutes.open.path, { deck }, owner.cookie, formatHeaders)
  expect(opened.status).toBe(200)
  const fold = (opened.json as { fold: { nodes: Record<string, unknown>; revs: Record<string, { parent?: number }> } })
    .fold
  expect(Object.keys(fold.nodes)).toHaveLength(Object.keys(fold.revs).length)
  const grow = await stack.edit(owner, deck, [
    { node: "x:900000", prop: "type", value: "shape" },
    { node: "x:900000", prop: "parent", value: { id: planted.slides[0], at: doom.orderKeyBetween(null, null) } },
  ] as never)
  expect(grow).toMatchObject({ ok: false, refused: "limit", field: "size" })
  const down = await stack.edit(owner, deck, [
    { node: "x:0", prop: "parent", value: null, base: fold.revs["x:0"]?.parent ?? 1 },
  ] as never)
  expect(down).toMatchObject({ ok: true })
  const token = (await stack.post(presentRoutes.link.path, { deck, on: true }, owner)) as { token: string }
  const shown = await ask(stack.base, "GET", `${presentRoutes.fold.path}?token=${encodeURIComponent(token.token)}`)
  expect(shown.json).toMatchObject({ ok: false, refusal: "large" })
  const guest = await ask(stack.base, "GET", `${guestRoutes.fold.path}?deck=${encodeURIComponent(deck)}`)
  expect(guest.json).toMatchObject({ ok: false, refusal: "large" })
  const made = await ask(stack.base, "POST", templateRoutes.make.path, { deck, keepImages: false }, owner.cookie)
  expect(made.json).toMatchObject({ ok: false, refusal: "large" })
  const mcp = new McpClient({ name: "airdesign-test", version: "0.0.0" })
  await mcp.connect(
    new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
      requestInit: { headers: { cookie: owner.cookie } },
    }),
  )
  const read = answered(await mcp.callTool({ name: "airdesign_execute", arguments: { deck, script: "get({})" } }))
  await mcp.close()
  expect(read).toMatchObject({ ok: false })
  expect(JSON.stringify(read)).toContain(`more than ${String(megabytes)} MB of layers`)
}, 600_000)
