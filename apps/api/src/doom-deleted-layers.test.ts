import { randomBytes } from "node:crypto"
import { type DeckId, doomRoutes, mcpRoutes } from "@airdesign/catalog"
import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { editDoom, removeDeletedLayers } from "./doom/doom-deck.js"
import { byPerson } from "./doom/edit-by.js"
import { startIds } from "./doom/doom-start.js"
import { scriptOf } from "@airdesign/agent/testing/evals"
import type { Sql } from "./platform/pool.js"

const mails: Mail[] = []
let base = ""
let admin = new Client()
let owner = { email: "", cookie: "" }
let decks: Sql
let close = async () => {}

const person: doom.Author = { kind: "person", id: "tab-1" }
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "deleted-layers-session")
  const deck = openPool(info.deck, "deleted-layers-deck")
  decks = deck
  const listen = new DeckListen(info.listen)
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  const served = await serve({
    session,
    deck,
    listen,
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    send: async (mail) => void mails.push(mail),
  })
  base = served.base
  const email = `aged${randomBytes(4).toString("hex")}@example.com`
  owner = { email, cookie: await signInByCode(base, mails, email) }
  close = async () => {
    await served.close()
    await listen.close()
    await Promise.all([session.end(), deck.end(), admin.end()])
  }
})

afterAll(async () => {
  await close()
})

const post = async (path: string, body: unknown) =>
  (await ask(base, "POST", path, body, owner.cookie)).json as Record<string, any>

const rows = async (deck: string) =>
  (await admin.query<{ id: string }>("select id from deck.doom_node where deck = $1 order by id", [deck])).rows.map(
    ({ id }) => id,
  )

const age = (deck: string, days: number, where: string, value: unknown) =>
  admin.query(`update deck.doom_edit set landed = now() - make_interval(days => $2) where deck = $1 and ${where}`, [
    deck,
    days,
    value,
  ])

async function removedEverywhere() {
  let total = 0
  for (let removed = await removeDeletedLayers(decks); removed > 0; removed = await removeDeletedLayers(decks))
    total += removed
  return total
}

async function opened(deck: string) {
  const answer = await post(doomRoutes.open.path, { deck })
  expect(answer.ok).toBe(true)
  const fold = doom.readFold(answer.fold)
  if (fold === undefined) throw new Error("Unable to read the deck")
  return fold
}

describe("removing deleted layers no undo can reach", () => {
  it("refuses a removal age shorter than undo reaches", async () => {
    for (const days of [0, -1, doom.limits.undoDays - 1]) {
      await expect(decks.query("select deck.remove_deleted_layers($1, 10)", [days])).rejects.toThrow(
        /undo reaches back 7 days/,
      )
    }
    await expect(decks.query("select deck.remove_deleted_layers_any_age($1, 10)", [7])).rejects.toThrow(
      /permission denied/,
    )
  })

  it("removes layers deleted 8 days ago, keeps 6-day ones, and refuses only the 8-day undo", async () => {
    const client = new McpClient({ name: "airdesign-test", version: "0.0.0" })
    await client.connect(
      new StreamableHTTPClientTransport(new URL(mcpRoutes.mcp.path, base), {
        requestInit: { headers: { cookie: owner.cookie } },
      }),
    )
    const call = async (name: string, args: Record<string, unknown>) =>
      (await client.callTool({ name: `airdesign_${name}`, arguments: args })).structuredContent as Record<string, any>
    try {
      const { deck } = await call("execute", { script: 'createDeck({ name: "Aged" })' })
      const slide = (await call("execute", { deck, script: 'insert({ kind: "slide" })' })).result
      const layer = async (name: string, parent: string) =>
        (
          await call("execute", {
            deck,
            script: scriptOf([{ op: "insert", kind: "shape", parent, text: name }]),
          })
        ).result as string
      const [old, young] = [await layer("Old", slide), await layer("Young", startIds.slide)]
      const oldRun = (await call("execute", { deck, script: `remove({ target: "${old}" })` })).runId
      const youngRun = (await call("execute", { deck, script: `remove({ target: "${young}" })` })).runId
      await age(deck, 8, "$3::text is null", null)
      await age(deck, 6, "edit -> 'author' ->> 'run' = $3", youngRun)
      const before = await rows(deck)
      expect(before).toEqual(expect.arrayContaining([old, young]))

      expect(await removedEverywhere()).toBeGreaterThanOrEqual(1)

      const after = await rows(deck)
      expect(before.length - after.length).toBe(1)
      expect(after).not.toContain(old)
      expect(after).toContain(young)

      expect(await call("undo_run", { deck, runId: youngRun })).toMatchObject({ ok: true })
      expect(doom.childrenOf(await opened(deck), startIds.slide).map(({ id }) => id)).toContain(young)
      expect(await call("undo_run", { deck, runId: oldRun })).toMatchObject({ ok: false, refusal: "expired" })

      const rev = (await opened(deck)).rev
      const late = await post(doomRoutes.edit.path, {
        deck,
        edit: { once: "late-undo", author: person, writes: [{ node: old, prop: "parent", value: at(slide) }] },
      })
      expect(late).toMatchObject({ ok: false, refusal: "edit" })
      const fold = await opened(deck)
      expect(fold.rev).toBe(rev)
      expect(fold.nodes.has(old as doom.NodeId)).toBe(false)
    } finally {
      await client.close()
    }
  })

  it("removes a deleted frame with the layers inside it, and keeps one a newer edit names", async () => {
    const deck = `aged${randomBytes(6).toString("hex")}`
    await post(doomRoutes.create.path, { deck })
    const [frame, inside, named] = [doom.nodeId("p:1"), doom.nodeId("p:2"), doom.nodeId("p:3")]
    const send = async (once: string, writes: readonly doom.Write[]) =>
      expect((await post(doomRoutes.edit.path, { deck, edit: { once, author: person, writes } })).ok).toBe(true)
    await send("add", [
      { node: frame, prop: "type", value: "frame" },
      { node: frame, prop: "parent", value: at(startIds.slide) },
      { node: inside, prop: "type", value: "shape" },
      { node: inside, prop: "parent", value: at(frame) },
      { node: named, prop: "type", value: "shape" },
      { node: named, prop: "parent", value: at(startIds.slide) },
    ])
    await send("delete", [
      { node: frame, prop: "parent", value: null },
      { node: named, prop: "parent", value: null },
    ])
    await age(deck, 8, "$3::text is null", null)
    await send("rename", [{ node: startIds.title, prop: "name", value: named }])
    const before = await rows(deck)

    await removedEverywhere()

    const after = await rows(deck)
    expect(before.filter((id) => !after.includes(id))).toEqual([frame, inside])
    expect(after).toContain(named)
    expect((await opened(deck)).nodes.has(named)).toBe(true)
  })
  it("refuses a restore that removal overtakes between its read and its write, never bringing a frame back empty", async () => {
    const deck = `aged${randomBytes(6).toString("hex")}`
    await post(doomRoutes.create.path, { deck })
    const [frame, inside] = [doom.nodeId("p:1"), doom.nodeId("p:2")]
    const send = async (once: string, writes: readonly doom.Write[]) =>
      expect((await post(doomRoutes.edit.path, { deck, edit: { once, author: person, writes } })).ok).toBe(true)
    await send("add", [
      { node: frame, prop: "type", value: "frame" },
      { node: frame, prop: "parent", value: at(startIds.slide) },
      { node: inside, prop: "type", value: "shape" },
      { node: inside, prop: "parent", value: at(frame) },
    ])
    await send("delete", [{ node: frame, prop: "parent", value: null }])
    await age(deck, 8, "$3::text is null", null)
    let overtaken = false
    const racing = {
      query: async (text: string, values?: unknown[]) => {
        if (!overtaken && text.includes("update deck.doom\n")) {
          overtaken = true
          expect(await removedEverywhere()).toBeGreaterThanOrEqual(2)
        }
        return decks.query(text, values)
      },
    } as unknown as Sql
    const restored = await editDoom(
      racing,
      {
        deck: deck as DeckId,
        edit: { once: "restore", author: person, writes: [{ node: frame, prop: "parent", value: at(startIds.slide) }] },
      },
      byPerson(owner.email),
    )
    expect(overtaken).toBe(true)
    const left = await rows(deck)
    expect({ ok: restored.ok, frame: left.includes(frame), inside: left.includes(inside) }).toEqual({
      ok: false,
      frame: false,
      inside: false,
    })
  })
})
