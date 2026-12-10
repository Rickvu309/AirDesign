import { randomBytes } from "node:crypto"
import { doomRoutes, readDeckId, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { beforeAll, expect, it } from "vitest"

import { editDoom } from "./doom/doom-deck.js"
import { startIds } from "./doom/doom-start.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import type { Sql } from "./platform/pool.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { standIn } from "./testing/stand-in.js"

let base = ""
let cookie = ""
let decks: Sql
const email = "owner@example.com"
const [block, value, label, far] = ["t:1", "t:2", "t:3", "t:4"].map(doom.nodeId) as [
  doom.NodeId,
  doom.NodeId,
  doom.NodeId,
  doom.NodeId,
]
const at = (id: doom.NodeId) => ({ id, at: doom.orderKeyBetween(null, null) })
const box = (x: number) => ({ x, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false })
const origin = { block: "kpi", props: { value: "42" } }

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "fence-session")
  decks = openPool(info.deck, "fence-deck")
  const listen = new DeckListen(info.listen)
  const mails: Mail[] = []
  const served = await serve({
    session,
    deck: decks,
    listen,
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    send: async (mail) => {
      mails.push(mail)
    },
  })
  base = served.base
  cookie = await signInByCode(base, mails, email)
  return async () => {
    await served.close()
    await listen.close()
    await Promise.all([session.end(), decks.end()])
  }
})

const post = (route: keyof typeof doomRoutes, body: unknown) => ask(base, "POST", doomRoutes[route].path, body, cookie)

const send = async (deck: DeckId, author: doom.Author, writes: readonly doom.Write[], extra: object = {}) => {
  const edit = { once: crypto.randomUUID(), author, writes, ...extra }
  const landed =
    author.kind === "agent"
      ? await editDoom(decks, { deck, edit }, standIn(email, author))
      : (await post("edit", { deck, edit })).json
  return landed as { readonly ok: boolean; readonly rev: number; readonly refused?: string }
}

const shapes = (parent: doom.NodeId, nodes: readonly doom.NodeId[]): doom.Write[] =>
  nodes.flatMap((node) => [
    { node, prop: "type", value: "shape" },
    { node, prop: "parent", value: at(parent) },
    { node, prop: "box", value: box(0) },
  ])

async function unlinkedByRun(): Promise<{ readonly deck: DeckId; readonly read: number }> {
  const id = readDeckId(`fence${randomBytes(6).toString("hex")}`)
  if (!id.ok) throw new Error("invalid deck id")
  expect((await post("create", { deck: id.deck })).json).toMatchObject({ ok: true })
  await send(id.deck, { kind: "person", id: "setup" }, [
    { node: block, prop: "type", value: "frame" },
    { node: block, prop: "parent", value: at(startIds.slide) },
    { node: block, prop: "box", value: box(0) },
    { node: block, prop: "origin", value: origin },
    ...shapes(block, [value, label]),
    ...shapes(startIds.slide, [far]),
  ])
  const run: doom.Author = { kind: "agent", id: "aira", run: "run-1" }
  const { rev } = await send(
    id.deck,
    run,
    [
      { node: label, prop: "parent", value: at(startIds.slide) },
      { node: block, prop: "origin", value: null },
    ],
    { phase: "start" },
  )
  return { deck: id.deck, read: rev }
}

const undoOf = (deck: DeckId, read: number) =>
  send(
    deck,
    { kind: "person", id: "tab" },
    [
      { node: label, prop: "parent", value: at(block) },
      { node: block, prop: "origin", value: origin, base: doom.rev(read) },
    ],
    { readBase: read, runUndo: { run: "run-1", undone: true } },
  )

it("lands a run's Undo over a write elsewhere in the deck, and refuses it over a write inside the block it links again", async () => {
  const other: doom.Author = { kind: "agent", id: "other", run: "run-2" }
  const elsewhere = await unlinkedByRun()
  await send(elsewhere.deck, other, [{ node: far, prop: "box", value: box(9) }], { phase: "start" })
  expect(await undoOf(elsewhere.deck, elsewhere.read)).toMatchObject({ ok: true })
  const inside = await unlinkedByRun()
  await send(inside.deck, other, [{ node: value, prop: "box", value: box(9) }], { phase: "start" })
  expect(await undoOf(inside.deck, inside.read)).toMatchObject({ ok: false, refused: "stale" })
})

it("refuses a run's Undo that deletes a frame another writer moved a layer into", async () => {
  const id = readDeckId(`fence${randomBytes(6).toString("hex")}`)
  if (!id.ok) throw new Error("invalid deck id")
  expect((await post("create", { deck: id.deck })).json).toMatchObject({ ok: true })
  await send(id.deck, { kind: "person", id: "setup" }, shapes(startIds.slide, [far]))
  const { rev: read } = await send(
    id.deck,
    { kind: "agent", id: "aira", run: "run-1" },
    [
      { node: block, prop: "type", value: "frame" },
      { node: block, prop: "parent", value: at(startIds.slide) },
      { node: block, prop: "box", value: box(0) },
    ],
    { phase: "start" },
  )
  await send(id.deck, { kind: "agent", id: "other", run: "run-2" }, [{ node: far, prop: "parent", value: at(block) }], {
    phase: "start",
  })
  expect(
    await send(id.deck, { kind: "person", id: "tab" }, [{ node: block, prop: "parent", value: null }], {
      readBase: read,
      runUndo: { run: "run-1", undone: true },
    }),
  ).toMatchObject({ ok: false, refused: "stale" })
})
