import { randomBytes } from "node:crypto"
import { doomRoutes, mcpRoutes, readDeckId, stampFormat } from "@airdesign/catalog"
import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { starts } from "@airdesign/doom/testing"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { editDoom, runPositions } from "./doom/doom-deck.js"
import { startIds } from "./doom/doom-start.js"
import type { Sql } from "./platform/pool.js"
import { standIn } from "./testing/stand-in.js"

const mails: Mail[] = []
let base = ""
let admin = new Client()
let owner = { email: "", cookie: "" }
let stranger = ""
let close = async () => {}
let decks: Sql

const agent = (run: string): doom.Author => ({ kind: "agent", id: "aira", run })
const person: doom.Author = { kind: "person", id: "tab-1" }
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })
const made = doom.nodeId("r:1")
const box = (x: number) => ({ x, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false })

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "doom-run-session")
  const deck = openPool(info.deck, "doom-run-deck")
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
  const sign = async () => {
    const email = `run${randomBytes(4).toString("hex")}@example.com`
    return { email, cookie: await signInByCode(base, mails, email) }
  }
  owner = await sign()
  stranger = (await sign()).cookie
  close = async () => {
    await served.close()
    await listen.close()
    await Promise.all([session.end(), deck.end(), admin.end()])
  }
})

afterAll(async () => {
  await close()
})

const post = async (path: string, body: unknown, cookie = owner.cookie) =>
  (await ask(base, "POST", path, body, cookie)).json as Record<string, any>

async function deckWithRun() {
  const deck = `run${randomBytes(6).toString("hex")}`
  await post(doomRoutes.create.path, { deck })
  const send = async (edit: Record<string, unknown> & { readonly author: doom.Author }) =>
    expect(
      edit.author.kind === "agent"
        ? (await editDoom(decks, { deck: deck as never, edit }, standIn(owner.email, edit.author))).ok
        : (await post(doomRoutes.edit.path, { deck, edit })).ok,
    ).toBe(true)
  await send({ once: "p1", author: person, writes: [{ node: startIds.title, prop: "box", value: box(5) }] })
  await send({
    once: "a1",
    author: agent("run-1"),
    phase: "start",
    writes: [{ node: startIds.title, prop: "box", value: box(10) }],
  })
  await send({
    once: "a2",
    author: agent("run-1"),
    writes: [
      { node: startIds.title, prop: "box", value: box(20) },
      { node: made, prop: "type", value: "shape" },
      { node: made, prop: "parent", value: at(startIds.slide) },
    ],
  })
  await send({ once: "other", author: agent("run-2"), phase: "start", writes: [] })
  return deck
}

async function connectAgent() {
  const client = new McpClient({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(mcpRoutes.mcp.path, base), {
      requestInit: { headers: { cookie: owner.cookie } },
    }),
  )
  const call = async (name: string, args: Record<string, unknown>) => {
    const { structuredContent: answer } = await client.callTool({ name: `airdesign_${name}`, arguments: args })
    if (typeof answer !== "object" || answer === null || !("ok" in answer) || answer.ok !== true)
      throw new Error(JSON.stringify(answer))
    const fields: Record<string, unknown> = { ...answer }
    return fields
  }
  return { client, call }
}

describe("a run's edits and the values each one replaced", () => {
  it("answers the run's edits in order, each at its revision, with the value and revision each write replaced", async () => {
    const deck = await deckWithRun()
    const answer = await post(doomRoutes.run.path, { deck, run: "run-1" })
    expect(answer.ok).toBe(true)
    expect(answer.edits.map((edit: { once: string; rev: number }) => [edit.once, edit.rev])).toEqual([
      ["a1", 3],
      ["a2", 4],
    ])
    expect(answer.replaced).toEqual([
      [{ node: startIds.title, key: "box", value: box(5), rev: 2 }],
      [
        { node: startIds.title, key: "box", value: box(10), rev: 3 },
        { node: made, key: "parent", value: null, rev: null },
      ],
    ])
    expect(doomRoutes.run.result(answer)).toMatchObject({ ok: true })
  })

  it("answers nothing for a run that never landed an edit", async () => {
    const deck = await deckWithRun()
    expect(await post(doomRoutes.run.path, { deck, run: "nobody" })).toMatchObject({
      ok: true,
      edits: [],
      replaced: [],
    })
  })

  it.each([
    [6, { ok: true }],
    [8, { ok: false, refusal: "expired" }],
  ])("answers a run whose first edit landed %i days ago with %o", async (days, answer) => {
    const deck = await deckWithRun()
    await admin.query(
      "update deck.doom_edit set landed = now() - make_interval(days => $2) where deck = $1 and once = 'a1'",
      [deck, days],
    )
    expect(await post(doomRoutes.run.path, { deck, run: "run-1" })).toMatchObject(answer)
  })

  it("refuses an agent's undo of a run older than 7 days with the reason", async () => {
    const { client, call } = await connectAgent()
    try {
      const { deck } = await call("execute", { script: 'createDeck({ name: "Aged" })' })
      const added = await call("execute", { deck, script: 'insert({ kind: "slide" })' })
      await admin.query("update deck.doom_edit set landed = now() - interval '8 days' where deck = $1", [deck])
      const { structuredContent: answer } = await client.callTool({
        name: "airdesign_undo_run",
        arguments: { deck, runId: added.runId },
      })
      expect(answer).toMatchObject({
        ok: false,
        reason: "failed",
        refusal: "expired",
        note: "Unable to undo. This run is more than 7 days old, and undo reaches back 7 days.",
      })
    } finally {
      await client.close()
    }
  })

  it("is the owner's alone, and refuses a deck that is not there", async () => {
    const deck = await deckWithRun()
    expect(await post(doomRoutes.run.path, { deck, run: "run-1" }, stranger)).toEqual(
      stampFormat({ ok: false, refusal: "owner" }),
    )
    expect(await post(doomRoutes.run.path, { deck: "nothere", run: "run-1" })).toEqual(
      stampFormat({ ok: false, refusal: "deck" }),
    )
  })

  it("keeps the replaced values only for an agent's edit", async () => {
    const deck = await deckWithRun()
    const rows = await admin.query(
      "select once, replaced is not null as kept from deck.doom_edit where deck = $1 order by rev",
      [deck],
    )
    expect(rows.rows).toEqual([
      { once: expect.any(String), kept: false },
      { once: "p1", kept: false },
      { once: "a1", kept: true },
      { once: "a2", kept: true },
      { once: "other", kept: true },
    ])
  })

  it.each(["compact", "original"])(
    "undoes a two-year calendar insert from the %s run record",
    async (record) => {
      const { client, call } = await connectAgent()
      try {
        const { deck } = await call("execute", { script: 'createDeck({ name: "Board" })' })
        const blank = await call("execute", { deck, script: 'insert({ kind: "slide" })' })
        const slide = doom.readNodeId(blank.result)
        if (slide === undefined) throw new Error("Unable to open the slide")
        const layers = async () => {
          const fold = doom.readFold((await post(doomRoutes.open.path, { deck })).fold)
          if (fold === undefined) throw new Error("Unable to open the deck")
          return { fold, roots: doom.childrenOf(fold, slide).map(({ id }) => id) }
        }
        const before = await layers()
        const sizes = () => admin.query("select elements, slides from deck.doom where id = $1", [deck])
        const initialSizes = (await sizes()).rows
        const years = (
          [
            ["2024", 366],
            ["2025", 365],
          ] as const
        ).map(([year, days]) => [year, Array.from({ length: days }, (_, day) => day % 64)])
        const inserted = await call("execute", {
          deck,
          script: `insert({ kind: "block", block: "calendar-heat-map", parent: ${JSON.stringify(slide)}, years: ${JSON.stringify(years)} })`,
        })
        const root = doom.readNodeId(inserted.result)
        if (root === undefined) throw new Error("Unable to open the calendar")
        const { fold, roots } = await layers()
        expect(roots).toEqual([...before.roots, root])
        expect(doom.descendantsOf(fold, root).filter(({ name }) => name?.startsWith("Day: "))).toHaveLength(731)

        if (record === "original") {
          await admin.query(
            `update deck.doom_edit set replaced = (
              select jsonb_agg(jsonb_build_object('node', w -> 'node', 'key', w -> 'prop', 'value', null, 'rev', null))
              from jsonb_array_elements(edit -> 'writes') as w where w ->> 'prop' <> 'type'
            ) where deck = $1 and rev = $2`,
            [deck, fold.rev],
          )
        }

        const log = await post(doomRoutes.run.path, { deck, run: inserted.runId })
        expect(log.ok).toBe(true)
        expect(doom.bytesOf(JSON.stringify(log))).toBeLessThan(doom.limits.body / 2)
        await call("undo_run", { deck, runId: inserted.runId })
        const undone = await layers()
        expect(undone.roots).toEqual(before.roots)
        expect([...undone.fold.nodes.keys()]).toEqual([...before.fold.nodes.keys()])
        expect((await sizes()).rows).toEqual(initialSizes)
        expect(await post(doomRoutes.since.path, { deck, rev: fold.rev })).toMatchObject({
          ok: true,
          edits: [{ writes: [{ node: root, prop: "parent", value: null, blockUndo: "discard" }] }],
        })
      } finally {
        await client.close()
      }
    },
    30_000,
  )

  it("undoes a block insert down to the layer a person edited after detaching the block", async () => {
    const { client, call } = await connectAgent()
    try {
      const { deck } = await call("execute", { script: 'createDeck({ name: "Board" })' })
      const blank = await call("execute", { deck, script: 'insert({ kind: "slide" })' })
      const inserted = await call("execute", {
        deck,
        script: `insert({ kind: "block", block: "kpi", parent: ${JSON.stringify(blank.result)}, box: { x: 120, y: 280, w: 1200, h: 0 } })`,
      })
      const opened = async () => {
        const fold = doom.readFold((await post(doomRoutes.open.path, { deck })).fold)
        if (fold === undefined) throw new Error("Unable to open the deck")
        return fold
      }
      const fold = await opened()
      const root = doom.readNodeId(inserted.result)
      if (root === undefined) throw new Error("Unable to open the KPI")
      const layer = (name: string) => doom.childrenOf(fold, root).find((child) => child.name === name)!.id
      const measure = layer("Measure")
      const number = layer("Number")
      const text = { ...doom.propOf(fold.nodes.get(measure), "text")!, chars: "Peer review kept this measure" }
      const peer = doom.land(
        fold,
        [
          { node: measure, prop: "name", value: "Peer-owned measure" },
          { node: measure, prop: "text", value: text },
        ],
        { author: person, once: "peer", measure: doom.measureWith({}), starts },
      )
      if (doom.isRefusal(peer)) throw new Error(JSON.stringify(peer))
      expect(await post(doomRoutes.edit.path, { deck, edit: doom.onTop(fold, peer.edit) })).toMatchObject({ ok: true })
      expect(doom.propOf((await opened()).nodes.get(root), "origin")).toBeUndefined()

      expect(await call("undo_run", { deck, runId: inserted.runId })).toMatchObject({ kept: [root] })
      const undone = await opened()
      expect(undone.nodes.get(measure)).toMatchObject({ name: "Peer-owned measure", parent: { id: root }, text })
      expect(undone.nodes.get(number)).toMatchObject({ parent: null })
    } finally {
      await client.close()
    }
  })
})

it("reads a layer's rotation and ancestors as of the start of its run, for the owner alone", async () => {
  const id = await deckWithRun()
  const parsed = readDeckId(id)
  if (!parsed.ok) throw new Error("Missing deck")
  const { deck } = parsed
  const group = doom.nodeId("test:1")
  const node = startIds.title
  const send = async (once: string, rotation: number, parent: doom.NodeId) =>
    expect(
      await post(doomRoutes.edit.path, {
        deck,
        edit: {
          once,
          author: person,
          writes: [
            ...(once === "group"
              ? [
                  { node: group, prop: "type", value: "frame" },
                  { node: group, prop: "parent", value: at(startIds.slide) },
                ]
              : []),
            { node: group, prop: "box", value: { ...box(0), rotation } },
            { node, prop: "parent", value: at(parent) },
          ],
        },
      }),
    ).toMatchObject({ ok: true })
  await send("group", 20, group)
  await send("ungroup", 45, startIds.slide)
  const nodes = [node]
  const prior = await runPositions(decks, { deck, rev: 6, nodes }, owner.email)
  const later = await runPositions(decks, { deck, rev: 7, nodes }, owner.email)
  expect(prior?.rotation(group)).toBe(20)
  expect(prior?.parent(node)).toBe(group)
  expect(prior?.parent(group)).toBe(startIds.slide)
  expect(later?.parent(node)).toBe(startIds.slide)
  expect(await runPositions(decks, { deck, rev: 6, nodes }, "stranger@example.com")).toBeUndefined()
})
