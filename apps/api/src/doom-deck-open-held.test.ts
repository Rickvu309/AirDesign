import { randomBytes } from "node:crypto"
import * as doom from "@airdesign/doom"
import type { Pool } from "pg"
import { Client } from "pg"
import { doomRoutes } from "@airdesign/catalog"
import { afterAll, beforeAll, expect, it } from "vitest"

import { postgresInfo } from "./testing/harness.js"
import { openPool } from "./index.js"
import { createDoom, editDoom, openDoom } from "./doom/doom-deck.js"
import { byPerson } from "./doom/edit-by.js"
import { startIds } from "./doom/doom-start.js"

let admin = new Client()
let pool: Pool
let email = ""

beforeAll(async () => {
  const info = await postgresInfo()
  pool = openPool(info.deck, "doom-deck-open-held")
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  email = `held${randomBytes(4).toString("hex")}@example.com`
  await admin.query("insert into session.account (email) values ($1)", [email])
})

afterAll(async () => {
  await Promise.all([pool.end(), admin.end()])
})

const person = { kind: "person", id: "tab" } as const
const layer = (round: number, at: number) => doom.nodeId(`t:${String(round * 100 + at + 1)}`)
const box = { x: 0, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false }

async function edit(deck: never, once: string, writes: readonly doom.Write[]) {
  const landed = await editDoom(pool, { deck, edit: { once, author: person, writes } }, byPerson(email))
  if (!landed.ok) throw new Error(JSON.stringify(landed))
}

async function churnedDeck(rounds: number, layers: number) {
  const deck = `held${randomBytes(6).toString("hex")}` as never
  await createDoom(pool, { deck }, email)
  let after: string | null = null
  for (let round = 0; round < rounds; round += 1) {
    const made = Array.from({ length: layers }, (_, at) => layer(round, at))
    await edit(
      deck,
      `add-${String(round)}`,
      made.flatMap((node): doom.Write[] => {
        after = doom.orderKeyBetween(after as never, null)
        return [
          { node, prop: "type", value: "shape" },
          { node, prop: "parent", value: { id: startIds.slide, at: after } },
          { node, prop: "box", value: box },
        ]
      }),
    )
    await edit(
      deck,
      `drop-${String(round)}`,
      made.map((node): doom.Write => ({ node, prop: "parent", value: null })),
    )
  }
  return deck
}

async function opened(parsed: Parameters<typeof openDoom>[1]) {
  const answer = await openDoom(pool, parsed, email)
  if (!answer.ok) throw new Error(JSON.stringify(answer))
  const fold = answer.fold as { readonly nodes: Record<string, unknown>; readonly revs: Record<string, unknown> }
  return { nodes: Object.keys(fold.nodes), revs: Object.keys(fold.revs), bytes: JSON.stringify(fold).length }
}

it("opens a deck with 1,200 deleted layers with its live layers and the deleted ones the tab names", async () => {
  const deck = await churnedDeck(40, 30)

  const everything = await opened({ deck, onces: [] })
  const live = await opened({ deck, onces: [], held: [] })
  const named = await opened({ deck, held: [layer(7, 3)] })

  expect(everything.nodes).toHaveLength(1_205)
  expect(live.nodes.sort()).toEqual(Object.values(startIds).sort())
  expect(live.revs.sort()).toEqual(live.nodes)
  expect(named.nodes.sort()).toEqual([...Object.values(startIds), layer(7, 3)].sort())
  expect(live.bytes * 50).toBeLessThan(everything.bytes)
})

it("opens a deck whose first slide was removed with its title and subtitle still inside it", async () => {
  const deck = `held${randomBytes(6).toString("hex")}` as never
  await createDoom(pool, { deck }, email)
  const second = doom.nodeId("t:9001")
  await edit(deck, "add-second", [
    { node: second, prop: "type", value: "slide" },
    {
      node: second,
      prop: "parent",
      value: { id: startIds.row, at: doom.orderKeyBetween(doom.orderKeyBetween(null, null), null) },
    },
  ])
  await edit(deck, "remove-first", [{ node: startIds.slide, prop: "parent", value: null }])

  const answer = await openDoom(pool, { deck, onces: [], held: [] }, email)
  const kept = await openDoom(pool, { deck, onces: [], held: [startIds.slide] }, email)

  expect(answer.ok && doomRoutes.open.result(answer)).toMatchObject({ ok: true })
  expect(answer.ok && Object.keys((answer.fold as { nodes: object }).nodes).sort()).toEqual(
    [startIds.deck, startIds.row, second].sort(),
  )
  expect(kept.ok && Object.keys((kept.fold as { nodes: object }).nodes).sort()).toEqual(
    [...Object.values(startIds), second].sort(),
  )
  expect(kept.ok && doomRoutes.open.result(kept)).toMatchObject({ ok: true })
})
