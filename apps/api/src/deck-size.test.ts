import { doomRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { afterAll, beforeAll, expect, it } from "vitest"

import { startIds } from "./doom/doom-start.js"
import { postgresInfo } from "./testing/harness.js"
import { type SharingStack, sharingStack } from "./testing/sharing-stack.js"

const most = 200_000
let stack: SharingStack

beforeAll(async () => {
  const info = await postgresInfo()
  const { Client } = await import("pg")
  const admin = new Client({ connectionString: info.admin })
  await admin.connect()
  const name = (await admin.query<{ name: string }>("select current_database() as name")).rows[0]!.name
  await admin.query(`alter database "${name}" set deck.size_limit = '${String(most)}'`)
  await admin.end()
  stack = await sharingStack()
}, 120_000)

afterAll(async () => {
  await stack.close()
}, 60_000)

const words = (chars: string) => ({ chars, spans: [], paras: [{}], style: "body", resize: "height", alignV: "top" })

const texts = (from: number, count: number) => {
  let after: string | null = null
  return Array.from({ length: count }, (_, at) => {
    after = doom.orderKeyBetween(after as never, null)
    const node = `x:${String(from + at)}`
    return [
      { node, prop: "type", value: "shape" },
      { node, prop: "parent", value: { id: startIds.slide, at: after } },
      { node, prop: "box", value: { x: at, y: 10, w: 400, h: 60, rotation: 0, flipH: false, flipV: false } },
      { node, prop: "text", value: words("a".repeat(7_000)) },
    ]
  }).flat()
}

const sized = async (deck: string) =>
  Number((await stack.admin.query<{ size: string }>("select size from deck.doom where id = $1", [deck])).rows[0]!.size)

it("keeps each deck's stored size, refuses an edit that grows a deck past it, and lets a full deck shrink", async () => {
  const owner = await stack.person("full")
  const deck = await stack.deckOf(owner)
  expect(await stack.edit(owner, deck, texts(0, 20) as never)).toMatchObject({ ok: true })
  const counted = Number(
    (
      await stack.admin.query<{ bytes: string }>(
        "select sum(octet_length(node::text) + coalesce(octet_length(revs::text), 0)) as bytes from deck.doom_node where deck = $1",
        [deck],
      )
    ).rows[0]!.bytes,
  )
  expect(await sized(deck)).toBe(counted)
  expect(await stack.edit(owner, deck, texts(20, 20) as never)).toMatchObject({
    ok: false,
    refusal: "edit",
    refused: "limit",
    field: "size",
  })
  expect(await sized(deck)).toBe(counted)
  const opened = await stack.post(doomRoutes.open.path, { deck }, owner)
  const base = (opened.fold?.revs?.["x:0"]?.text as number | undefined) ?? 1
  const shorter = await stack.edit(owner, deck, [{ node: "x:0", prop: "text", value: words("short"), base }] as never)
  expect(shorter).toMatchObject({ ok: true })
  expect(await sized(deck)).toBeLessThan(counted)
})

it("counts an older deck's size on its first write and lets it be edited down while it is over", async () => {
  const owner = await stack.person("older")
  const deck = await stack.deckOf(owner)
  expect(await stack.edit(owner, deck, texts(0, 25) as never)).toMatchObject({ ok: true })
  await stack.admin.query("set deck.size_limit = '70000000'")
  await stack.admin.query(
    `update deck.doom_node set node = jsonb_set(node, '{text,chars}', to_jsonb(repeat('b', 7990)))
     where deck = $1 and id like 'x:%'`,
    [deck],
  )
  await stack.admin.query("update deck.doom set size = null where id = $1", [deck])
  await stack.admin.query("reset deck.size_limit")
  expect((await stack.post(doomRoutes.open.path, { deck }, owner)).ok).toBe(true)
  expect(await stack.edit(owner, deck, texts(25, 1) as never)).toMatchObject({ ok: false, field: "size" })
  const opened = await stack.post(doomRoutes.open.path, { deck }, owner)
  const base = (opened.fold?.revs?.["x:1"]?.text as number | undefined) ?? 1
  expect(
    await stack.edit(owner, deck, [{ node: "x:1", prop: "text", value: words("short"), base }] as never),
  ).toMatchObject({
    ok: true,
  })
  expect(await sized(deck)).toBeGreaterThan(most)
})
