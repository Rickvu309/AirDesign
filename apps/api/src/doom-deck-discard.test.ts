import { randomUUID } from "node:crypto"
import { doomRoutes, stampFormat } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { starts } from "@airdesign/doom/testing"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { editDoom } from "./doom/doom-deck.js"
import { byPerson } from "./doom/edit-by.js"
import { startIds } from "./doom/doom-start.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { heldQueries } from "./testing/held-queries.js"

async function start() {
  const info = await postgresInfo()
  const session = openPool(info.session, "discard-session")
  const decks = openPool(info.deck, "discard-deck")
  const listen = new DeckListen(info.listen)
  const admin = new Client({ connectionString: info.admin })
  await admin.connect()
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
  const close = async () => {
    await served.close()
    await listen.close()
    await Promise.all([session.end(), decks.end(), admin.end()])
  }
  return { admin, base: served.base, close, decks, mails }
}

let stack: Awaited<ReturnType<typeof start>>
let owner: { email: string; cookie: string }
let stranger: { email: string; cookie: string }

async function account() {
  const email = `discard-${randomUUID()}@example.com`
  return { email, cookie: await signInByCode(stack.base, stack.mails, email) }
}

beforeAll(async () => {
  stack = await start()
  owner = await account()
  stranger = await account()
})

afterAll(() => stack?.close())

const post = (route: keyof typeof doomRoutes, body: unknown, cookie: string) =>
  ask(stack.base, "POST", doomRoutes[route].path, body, cookie)

async function made(cookie = owner.cookie) {
  const deck = randomUUID()
  expect((await post("create", { deck }, cookie)).json).toMatchObject({ ok: true })
  return deck
}

const at = (id: doom.NodeId) => ({ id, at: doom.orderKeyBetween(null, null) })
const edit = (writes: readonly doom.Write[], id = "tab") => ({
  once: randomUUID(),
  author: { kind: "person", id } satisfies doom.Author,
  writes,
})
const send = (deck: string, writes: readonly doom.Write[], cookie = owner.cookie) =>
  post("edit", { deck, edit: edit(writes) }, cookie)

const block = doom.nodeId("calendar:1")
const cell = doom.nodeId("calendar:2")
const calendar: readonly doom.Write[] = [
  { node: block, prop: "type", value: "frame" },
  { node: block, prop: "parent", value: at(startIds.slide) },
  { node: block, prop: "origin", value: { block: "calendar-heat-map", props: {} } },
  { node: cell, prop: "type", value: "shape" },
  { node: cell, prop: "parent", value: at(block) },
]
const discard: doom.Write = { node: block, prop: "parent", value: null, base: doom.rev(2), blockUndo: "discard" }
const renameCell: doom.Write = { node: cell, prop: "name", value: "Tab B" }

async function opened(deck: string) {
  const read = doomRoutes.open.result((await post("open", { deck }, owner.cookie)).json)
  if (!read.ok) throw new Error(JSON.stringify(read))
  return read.fold
}

it("limits discard undo to untouched inserted rows in the caller's deck", async () => {
  const deck = await made()
  const other = await made(stranger.cookie)
  expect((await send(other, calendar, stranger.cookie)).json).toMatchObject({ ok: true, rev: 2 })
  expect((await send(other, [discard])).json).toEqual(stampFormat({ ok: false, refusal: "owner" }))
  expect((await send(deck, [discard])).json).toMatchObject({ ok: false, refusal: "edit", refused: "missing" })
  expect((await send(deck, calendar)).json).toMatchObject({ ok: true, rev: 2 })
  const { base: _base, ...unbased } = discard
  expect((await send(deck, [unbased])).json).toMatchObject({ ok: false, refusal: "edit", refused: "stale" })
  await expect(
    stack.decks.query("select deck.discard_undo_rows($1, $2, 2, 2)", [other, owner.email]),
  ).rejects.toMatchObject({
    code: "42501",
  })
  await expect(
    stack.decks.query("select deck.discard_undo_rows($1, $2, 2, 2)", [deck, owner.email]),
  ).rejects.toMatchObject({
    code: "23514",
  })
  expect((await send(deck, [discard])).json).toMatchObject({ ok: true, rev: 3 })
  expect(
    (
      await stack.admin.query(
        "select deck, id from deck.doom_node where deck in ($1, $2) and id in ($3, $4) order by id",
        [deck, other, block, cell],
      )
    ).rows,
  ).toEqual([
    { deck: other, id: block },
    { deck: other, id: cell },
  ])
})

it.each(["undo", "cell edit"] as const)("rechecks a calendar after the %s wins the revision race", async (winner) => {
  const deck = await made()
  const parsed = doomRoutes.edit.read({ deck, edit: edit([]) })
  if (!parsed.ok) throw new Error(JSON.stringify(parsed))
  expect((await send(deck, calendar)).json).toMatchObject({ ok: true, rev: 2 })
  const [first, second] = winner === "undo" ? [discard, renameCell] : [renameCell, discard]
  const held = heldQueries(stack.decks)
  const write = held.hold("with updated as")
  const late = editDoom(held.db, { deck: parsed.deck, edit: edit([second]) }, byPerson(owner.email))
  await write.reached
  try {
    expect((await send(deck, [first])).json).toMatchObject({ ok: true, rev: 3 })
  } finally {
    write.release()
  }
  expect(await late).toMatchObject({ ok: false, refusal: "edit", refused: winner === "undo" ? "missing" : "stale" })
  const { rows } = await stack.admin.query(
    `select n.id, n.node ->> 'name' as name, n.parent, p.id as stored_parent from deck.doom_node n
    left join deck.doom_node p on p.deck = n.deck and p.id = n.parent
    where n.deck = $1 and (n.id in ($2, $3) or (n.parent is not null and p.id is null)) order by n.id`,
    [deck, block, cell],
  )
  expect(rows).toEqual(
    winner === "undo"
      ? []
      : [
          { id: block, name: null, parent: startIds.slide, stored_parent: startIds.slide },
          { id: cell, name: "Tab B", parent: block, stored_parent: block },
        ],
  )
})

it("saves a per-layer undo after a second tab edits and detaches the inserted block", async () => {
  const deck = await made()
  const before = await opened(deck)
  const sibling = doom.nodeId("calendar:3")
  const text = (chars: string): doom.Text => ({
    chars,
    spans: [],
    paras: [{}],
    style: "body",
    resize: "height",
    alignV: "top",
  })
  const insert = edit(
    [
      ...calendar,
      { node: cell, prop: "text", value: text("Before") },
      { node: sibling, prop: "type", value: "shape" },
      { node: sibling, prop: "parent", value: { id: block, at: doom.orderKeyBetween(at(block).at, null) } },
    ],
    "tab-a",
  )
  expect((await post("edit", { deck, edit: insert }, owner.cookie)).json).toMatchObject({ ok: true, rev: 2 })
  const measure = doom.measureWith({})
  const inserted = await opened(deck)
  const peer = doom.land(inserted, [{ node: cell, prop: "text", value: text("Peer edit") }, renameCell], {
    author: { kind: "person", id: "tab-b" },
    once: randomUUID(),
    measure,
    starts,
  })
  if (doom.isRefusal(peer)) throw new Error(JSON.stringify(peer))
  expect((await post("edit", { deck, edit: doom.onTop(inserted, peer.edit) }, owner.cookie)).json).toMatchObject({
    ok: true,
    rev: 3,
  })
  const detached = await opened(deck)
  expect(doom.propOf(detached.nodes.get(block), "origin")).toBeUndefined()
  expect((await send(deck, [discard])).json).toMatchObject({ ok: false, refusal: "edit", refused: "stale" })

  await stack.admin.query("begin")
  try {
    const attempted = edit([discard], "tab-a")
    await stack.admin.query("update deck.doom set rev = 4 where id = $1", [deck])
    await stack.admin.query("insert into deck.doom_edit (deck, rev, once, edit) values ($1, 4, $2, $3)", [
      deck,
      attempted.once,
      attempted,
    ])
    await stack.admin.query("set local role deck")
    await expect(
      stack.admin.query("select deck.discard_undo_rows($1, $2, 4, 3)", [deck, owner.email]),
    ).rejects.toMatchObject({ code: "23514" })
  } finally {
    await stack.admin.query("rollback")
  }

  const logged = doomRoutes.since.result((await post("since", { deck, rev: before.rev }, owner.cookie)).json)
  if (!logged.ok) throw new Error(JSON.stringify(logged))
  const step = doom.readLanded(logged.edits[0], before)
  if (doom.isRefusal(step)) throw new Error(JSON.stringify(step))
  const undone = doom.undo(
    detached,
    { step, before },
    { author: insert.author, once: randomUUID(), measure, owned: new Set() },
  )
  if (doom.isRefusal(undone)) throw new Error(JSON.stringify(undone))
  expect((await post("edit", { deck, edit: undone.edit }, owner.cookie)).json).toMatchObject({ ok: true, rev: 4 })
  const saved = await opened(deck)
  expect(doom.onDeck(saved.nodes, cell)).toBe(true)
  expect(saved.nodes.get(cell)).toMatchObject({ name: "Tab B", text: { chars: "Peer edit" } })
  expect(saved.nodes.get(sibling)).toMatchObject({ parent: null })
  expect(doom.propOf(saved.nodes.get(block), "origin")).toBeUndefined()
})
