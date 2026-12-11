import { randomBytes } from "node:crypto"
import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { createDoom, editDoom, openDoom } from "./doom/doom-deck.js"
import { byPerson } from "./doom/edit-by.js"
import { startIds } from "./doom/doom-start.js"
import { postgresInfo } from "./testing/harness.js"
import { openPool } from "./platform/pool.js"

const email = `parts${randomBytes(4).toString("hex")}@example.com`
const person: doom.Author = { kind: "person", id: "tab" }
const frames = ["p:1", "p:2"].map(doom.nodeId)
const shapes = ["p:3", "p:4", "p:5"].map(doom.nodeId)
const layers = [...frames, ...shapes]
const typeOf = (id: doom.NodeId) => (frames.includes(id) ? "frame" : "shape")
const at = fc.constantFrom(null, "a0", "a1", "Zz").map((key) => doom.orderKeyBetween(key as doom.OrderKey | null, null))
const place = fc.record({ id: fc.constantFrom(startIds.slide, ...frames), at })
const box = fc.record({
  x: fc.integer({ min: 0, max: 1500 }),
  y: fc.integer({ min: 0, max: 900 }),
  w: fc.integer({ min: 1, max: 600 }),
  h: fc.integer({ min: 1, max: 400 }),
  rotation: fc.constant(0),
  flipH: fc.constant(false),
  flipV: fc.constant(false),
})

const step: fc.Arbitrary<readonly doom.Write[]> = fc.oneof(
  fc.record({ node: fc.constantFrom(...layers), parent: place, box }).map(({ node, parent, box }) => [
    { node, prop: "type", value: typeOf(node) },
    { node, prop: "parent", value: parent },
    { node, prop: "box", value: box },
  ]),
  fc
    .record({ node: fc.constantFrom(...layers), parent: fc.oneof(fc.constant(null), place) })
    .map(({ node, parent }) => [{ node, prop: "parent", value: parent }]),
  fc
    .record({ node: fc.constantFrom(...layers, startIds.title), box })
    .map(({ node, box }) => [{ node, prop: "box", value: box }]),
  fc
    .record({ node: fc.constantFrom(...layers), name: fc.string({ maxLength: 8 }) })
    .map(({ node, name }) => [{ node, prop: "name", value: name }]),
  fc
    .record({ node: fc.constantFrom(...layers), hidden: fc.boolean() })
    .map(({ node, hidden }) => [{ node, prop: "hidden", value: hidden }]),
) as fc.Arbitrary<readonly doom.Write[]>

const made: readonly doom.Write[] = layers.flatMap(
  (node, index) =>
    [
      { node, prop: "type", value: typeOf(node) },
      { node, prop: "parent", value: { id: startIds.slide, at: doom.orderKeyBetween(null, null) } },
      { node, prop: "box", value: { x: index * 100, y: 0, w: 80, h: 80, rotation: 0, flipH: false, flipV: false } },
    ] as doom.Write[],
)

const edit = fc.array(step, { minLength: 1, maxLength: 2 }).map((steps) => steps.flat())

let pool = openPool("postgres://unused")
let admin = new Client()

beforeAll(async () => {
  const info = await postgresInfo()
  await pool.end()
  pool = openPool(info.deck, "part-equal")
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  await admin.query("insert into session.account (email) values ($1)", [email])
})

afterAll(async () => {
  await pool.end()
  await admin.end()
})

function reachable(fold: doom.Doom): ReadonlyMap<doom.NodeId, unknown> {
  const seen = new Map<doom.NodeId, unknown>()
  const walk = (id: doom.NodeId): void => {
    seen.set(id, { node: fold.nodes.get(id), revs: doom.revsToJson(fold.revs.get(id)) })
    for (const child of doom.childrenOf(fold, id)) walk(child.id)
  }
  walk(startIds.deck)
  return seen
}

it("lands every edit on the partial fold as it lands on the whole deck: same answer, layers, revs and counts", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(edit, { minLength: 1, maxLength: 14 }).map((edits) => [made, ...edits]),
      async (edits) => {
        const deck = `parts${randomBytes(6).toString("hex")}` as DeckId
        const made = await createDoom(pool, { deck, onces: [] }, email)
        expect(made.ok).toBe(true)
        const first = await openDoom(pool, { deck, onces: [] }, email)
        const start = first.ok ? doom.readFold(first.fold) : undefined
        if (start === undefined) throw new Error("Unable to open the deck")
        let whole: doom.Doom = start
        for (const [index, writes] of edits.entries()) {
          const raw = { once: `e${String(index)}`, author: person, writes }
          const read = doom.readEdit(raw, whole)
          const before = whole
          const landing = doom.isRefusal(read)
            ? read
            : doom.landEdit(
                before,
                { ...read, rev: doom.rev(before.rev + 1) },
                { accepting: true, counts: () => doom.countsOf(before), deck: () => doom.hasDeck(before) },
              )
          const answer = await editDoom(pool, { deck, edit: raw }, byPerson(email))
          expect(answer.ok, JSON.stringify({ writes, answer })).toBe(!doom.isRefusal(landing))
          if (doom.isRefusal(landing)) continue
          whole = landing.doom
          expect(answer).toMatchObject({ rev: whole.rev })
          const opened = await openDoom(pool, { deck, onces: [] }, email)
          const stored = opened.ok ? doom.readFold(opened.fold) : undefined
          if (stored === undefined) throw new Error("Unable to open the deck")
          expect(reachable(stored)).toEqual(reachable(whole))
          const counts = await admin.query<{ elements: number; slides: number }>(
            "select elements, slides from deck.doom where id = $1",
            [deck],
          )
          expect(counts.rows[0]).toEqual(doom.countsOf(whole))
        }
      },
    ),
    { numRuns: 15 },
  )
}, 120_000)
