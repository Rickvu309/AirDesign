import { limits } from "@airdesign/doom"
import fc from "fast-check"
import { afterAll, beforeAll, expect, it } from "vitest"

import { sinceDoom } from "./doom/doom-deck.js"
import type { Sql } from "./platform/pool.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("since")
})

afterAll(async () => {
  await stack.close()
})

const pad = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 2_000 }) },
  { weight: 5, arbitrary: fc.integer({ min: 100_000, max: 600_000 }) },
  { weight: 1, arbitrary: fc.integer({ min: 900_000, max: 1_300_000 }) },
)

const history = fc.oneof(
  { weight: 4, arbitrary: fc.array(pad, { minLength: 0, maxLength: 12 }) },
  { weight: 1, arbitrary: fc.array(fc.integer({ min: 0, max: 50 }), { minLength: 95, maxLength: 130 }) },
)

function counting(db: Sql, gathered: number[]): Sql {
  return new Proxy(db, {
    get(inner, key) {
      if (key !== "query") return Reflect.get(inner, key) as unknown
      return async (text: string, values: unknown[]) => {
        const answer = await inner.query<{ edits?: unknown[] }>(text, values)
        for (const row of answer.rows) if (Array.isArray(row.edits)) gathered.push(row.edits.length)
        return answer
      }
    },
  })
}

it("answers the edits right after the cursor in rev order, within the body limit unless one edit alone is larger, gathering no more", async () => {
  await fc.assert(
    fc.asyncProperty(history, fc.oneof(fc.constant(0), fc.nat(3), fc.nat()), async (pads, cursorAt) => {
      const deck = await stack.deckOf(owner)
      await stack.admin.query(
        `insert into deck.doom_edit (deck, rev, once, edit)
         select $1, 1 + at, 'pad-' || at, jsonb_build_object('once', 'pad-' || at, 'writes', '[]'::jsonb, 'pad', repeat('x', size))
         from unnest($2::int[]) with ordinality as padded(size, at)`,
        [deck, pads],
      )
      const head = 1 + pads.length
      await stack.admin.query("update deck.doom set rev = $2 where id = $1", [deck, head])
      const sized = await stack.admin.query<{ rev: number; bytes: number }>(
        "select rev, octet_length(edit::text) as bytes from deck.doom_edit where deck = $1 order by rev",
        [deck],
      )
      const bytes = new Map(sized.rows.map((row) => [row.rev, row.bytes]))
      const cursor = 1 + (cursorAt % (head + 2))
      const gathered: number[] = []
      const caught = await sinceDoom(counting(stack.deck, gathered), { deck: deck as never, rev: cursor }, owner.email)
      if (cursor > head) {
        expect(caught).toEqual({ ok: false, refusal: "cursor" })
        return
      }
      if (caught.ok !== true) throw new Error(JSON.stringify(caught))
      expect(caught.rev).toBe(head)
      const revs = caught.edits.map((edit) => edit.rev)
      expect(revs).toEqual(revs.map((_, at) => cursor + 1 + at))
      expect(revs.every((rev) => rev <= head)).toBe(true)
      const sum = revs.reduce((total, rev) => total + bytes.get(rev)!, 0)
      if (revs.length > 1) expect(sum).toBeLessThanOrEqual(limits.body)
      const next = cursor + 1 + revs.length
      if (next <= head && revs.length < 100) expect(sum + bytes.get(next)!).toBeGreaterThan(limits.body)
      if (cursor < head) expect(revs.length).toBeGreaterThan(0)
      expect(gathered).toEqual([revs.length])
    }),
    { numRuns: 25 },
  )
}, 90_000)
