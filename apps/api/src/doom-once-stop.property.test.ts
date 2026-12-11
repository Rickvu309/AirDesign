import { randomBytes } from "node:crypto"
import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { createDoom, editDoom, openDoom } from "./doom/doom-deck.js"
import { spendOnce } from "./doom/spend-once.js"
import { byPerson } from "./doom/edit-by.js"
import { startIds } from "./doom/doom-start.js"
import { postgresInfo } from "./testing/harness.js"
import { openPool } from "./platform/pool.js"

const email = `stops${randomBytes(4).toString("hex")}@example.com`
const person: doom.Author = { kind: "person", id: "tab" }
const layers = ["p:3", "p:4", "p:5"].map(doom.nodeId)

const call = (at: number): readonly doom.Write[] => [
  { node: layers[at]!, prop: "type", value: "shape" },
  { node: layers[at]!, prop: "parent", value: { id: startIds.slide, at: doom.orderKeyBetween(null, null) } },
  {
    node: layers[at]!,
    prop: "box",
    value: { x: at * 100, y: 0, w: 80, h: 80, rotation: 0, flipH: false, flipV: false },
  },
]

const event = fc.record({ kind: fc.constantFrom("land" as const, "stop" as const), once: fc.nat(layers.length - 1) })

let pool = openPool("postgres://unused")
let admin = new Client()

beforeAll(async () => {
  const info = await postgresInfo()
  await pool.end()
  pool = openPool(info.deck, "once-stop")
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  await admin.query("insert into session.account (email) values ($1)", [email])
})

afterAll(async () => {
  await pool.end()
  await admin.end()
})

it("lands each call at most once, and never once a Stop has spent it, in any order of calls and Stops", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(event, { minLength: 1, maxLength: 7 }), async (events) => {
      const deck = `stops${randomBytes(6).toString("hex")}` as DeckId
      expect((await createDoom(pool, { deck, onces: [] }, email)).ok).toBe(true)
      const opened = async () => {
        const answer = await openDoom(pool, { deck, onces: [] }, email)
        const fold = answer.ok ? doom.readFold(answer.fold) : undefined
        if (fold === undefined) throw new Error("Unable to open the deck")
        return fold
      }
      const start = (await opened()).rev
      const reached = new Set<number>()
      const landed = new Set<number>()
      for (const { kind, once } of events) {
        const name = `call-${String(once)}`
        if (kind === "stop") expect(await spendOnce(pool, email, deck, name)).toBeUndefined()
        else
          expect(
            (await editDoom(pool, { deck, edit: { once: name, author: person, writes: call(once) } }, byPerson(email)))
              .ok,
          ).toBe(true)
        if (kind === "land" && !reached.has(once)) landed.add(once)
        reached.add(once)
      }
      const fold = await opened()
      for (const [at, node] of layers.entries())
        expect(fold.nodes.has(node) && doom.parentOf(fold.nodes.get(node)) != null, `call-${String(at)}`).toBe(
          landed.has(at),
        )
      expect(fold.rev).toBe(start + reached.size)
    }),
    { numRuns: 15 },
  )
}, 120_000)
