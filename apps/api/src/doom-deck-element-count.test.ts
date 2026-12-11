import { randomBytes } from "node:crypto"
import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { elementsOnDeck } from "@airdesign/doom/testing"
import type { Pool } from "pg"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { postgresInfo } from "./testing/harness.js"
import { openPool } from "./index.js"
import { createDoom, editDoom, openDoom } from "./doom/doom-deck.js"
import { byPerson } from "./doom/edit-by.js"
import { startIds } from "./doom/doom-start.js"

let admin = new Client()
let pool: Pool
let email = ""
let edits = 0

beforeAll(async () => {
  const info = await postgresInfo()
  pool = openPool(info.deck, "doom-deck-element-count")
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  email = `count${randomBytes(4).toString("hex")}@example.com`
  await admin.query("insert into session.account (email) values ($1)", [email])
})

afterAll(async () => {
  await Promise.all([pool.end(), admin.end()])
})

const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })
const placed = (node: doom.NodeId, type: string, parent: doom.NodeId) => [
  { node, prop: "type", value: type },
  { node, prop: "parent", value: at(parent) },
]

it("keeps the stored count equal to a recount when a frame of layers leaves the deck and comes back", async () => {
  const deck = `count${randomBytes(6).toString("hex")}`
  await createDoom(pool, { deck: deck as never }, email)
  const lands = async (writes: readonly unknown[]) => {
    const edit = { once: `count-${String((edits += 1))}`, author: { kind: "person", id: "tab-1" }, writes }
    const answer = await editDoom(pool, { deck: deck as never, edit }, byPerson(email))
    if (!answer.ok) throw new Error(JSON.stringify(answer))
    const opened = await openDoom(pool, { deck: deck as never }, email)
    const fold = opened.ok ? doom.readFold(opened.fold) : undefined
    if (fold === undefined) throw new Error(JSON.stringify(opened))
    const stored = (await admin.query("select elements from deck.doom where id = $1", [deck])).rows[0] as {
      elements: number
    }
    expect(stored.elements).toBe(elementsOnDeck(fold))
    return { rev: answer.rev, elements: stored.elements }
  }
  const [outer, inner, loose, kept] = [
    doom.nodeId("v:0"),
    doom.nodeId("v:1"),
    doom.nodeId("v:2"),
    doom.nodeId("v:3"),
  ] as const
  const layers = Array.from({ length: 300 }, (_, index) => doom.nodeId(`v:${String(index + 4)}`))
  const built = await lands([
    ...placed(outer, "frame", startIds.slide),
    ...placed(inner, "frame", outer),
    ...layers.flatMap((layer) => placed(layer, "shape", inner)),
    ...placed(loose, "frame", startIds.slide),
    ...placed(kept, "shape", loose),
  ])
  expect(built.elements).toBe(308)
  const removed = await lands([{ node: outer, prop: "parent", value: null }])
  expect(removed.elements).toBe(6)
  expect((await lands([{ node: loose, prop: "parent", value: at(inner) }])).elements).toBe(4)
  const back = await lands([{ node: outer, prop: "parent", value: at(startIds.slide), base: removed.rev }])
  expect(back.elements).toBe(308)
})

it("writes no row for layers an edit made and removed, and refuses a create on a stored layer", async () => {
  const deck = `count${randomBytes(6).toString("hex")}`
  await createDoom(pool, { deck: deck as never }, email)
  const rows = async () =>
    Number(
      ((await admin.query("select count(*) from deck.doom_node where deck = $1", [deck])).rows[0] as { count: string })
        .count,
    )
  const before = await rows()
  const edit = (once: string, writes: readonly unknown[]) => ({
    once,
    author: { kind: "person", id: "tab-1" },
    writes,
  })
  const [frame, inner] = [doom.nodeId("g:0"), doom.nodeId("g:1")]
  const gone = await editDoom(
    pool,
    {
      deck: deck as never,
      edit: edit(`gone-${deck}`, [
        ...placed(frame, "frame", startIds.slide),
        ...placed(inner, "shape", frame),
        { node: frame, prop: "parent", value: null },
      ]),
    },
    byPerson(email),
  )
  expect(gone.ok).toBe(true)
  expect(await rows()).toBe(before)
  const again = await editDoom(
    pool,
    { deck: deck as never, edit: edit(`again-${deck}`, placed(startIds.slide, "slide", startIds.row)) },
    byPerson(email),
  )
  expect(again).toMatchObject({ ok: false, refusal: "edit", refused: "shape", node: startIds.slide, prop: "type" })
})
