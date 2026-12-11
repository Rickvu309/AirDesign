import { randomBytes } from "node:crypto"
import { readDeckId, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { createDoom, editDoom } from "./doom/doom-deck.js"
import { startIds } from "./doom/doom-start.js"
import { trimHistory } from "./doom/history-trim.js"
import { postgresInfo } from "./testing/harness.js"
import { standIn } from "./testing/stand-in.js"
import { openPool } from "./index.js"

let admin = new Client()
let decks: ReturnType<typeof openPool>
let accounts: string[] = []

beforeAll(async () => {
  const info = await postgresInfo()
  decks = openPool(info.deck, "stored-bytes-property")
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
}, 60_000)

afterAll(async () => {
  await decks.end()
  await admin.end()
})

const tag = () => randomBytes(5).toString("hex")

const words = fc
  .oneof(
    fc.string({ unit: "grapheme", maxLength: 30 }),
    fc.constantFrom("a: b, c", '{"x": 1, "y": [2, 3]}', 'quote " and \\ slash', "é, ü: ß"),
  )
  .map((text) => `Name ${text.replace(/\p{Cc}/gu, " ")}`)

type Op =
  | { readonly kind: "name"; readonly who: number; readonly deck: number; readonly words: string }
  | { readonly kind: "run"; readonly who: number; readonly deck: number; readonly x: number; readonly words: string }
  | { readonly kind: "age"; readonly deck: number; readonly share: number }
  | { readonly kind: "trim"; readonly deck: number }

const op: fc.Arbitrary<Op> = fc.oneof(
  { weight: 5, arbitrary: fc.record({ kind: fc.constant("name" as const), who: fc.nat(2), deck: fc.nat(1), words }) },
  {
    weight: 3,
    arbitrary: fc.record({
      kind: fc.constant("run" as const),
      who: fc.nat(2),
      deck: fc.nat(1),
      x: fc.integer({ min: -1000, max: 1000 }),
      words,
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      kind: fc.constant("age" as const),
      deck: fc.nat(1),
      share: fc.double({ min: 0, max: 1, noNaN: true }),
    }),
  },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant("trim" as const), deck: fc.nat(1) }) },
)

const named = (deck: string): DeckId => {
  const read = readDeckId(deck)
  if (!read.ok) throw new Error(`not a deck id: ${deck}`)
  return read.deck
}

async function opened() {
  accounts = [0, 1, 2].map(() => `stored${tag()}@example.com`)
  await admin.query("insert into session.account (email) select unnest($1::text[])", [accounts])
  const made: DeckId[] = []
  for (const _ of [0, 1]) {
    const deck = named(`stored${tag()}`)
    await createDoom(decks, { deck }, accounts[0]!)
    await admin.query("insert into deck.deck_share (deck_id, email, role) select $1, unnest($2::text[]), 'can-edit'", [
      deck,
      accounts.slice(1),
    ])
    made.push(deck)
  }
  return made
}

async function landed(deck: DeckId, email: string, edit: Record<string, unknown>) {
  const by = standIn(email, edit.author as { readonly kind: string; readonly id: string })
  const answer = await editDoom(decks, { deck, edit }, by, undefined, undefined, true)
  if (!answer.ok) throw new Error(JSON.stringify(answer))
}

const measured = `select d.stored::bigint as stored,
  (select coalesce(sum(octet_length(e.edit::text) + coalesce(octet_length(e.replaced::text), 0)), 0)
    from deck.doom_edit e where e.deck = d.id)::bigint as rows
  from deck.doom d where d.id = $1`

async function counted(made: readonly DeckId[]) {
  const each = []
  for (const deck of made) each.push((await admin.query<{ stored: string; rows: string }>(measured, [deck])).rows[0]!)
  const charged = await admin.query<{ total: string }>(
    `select coalesce(sum(d.stored::numeric * b.bytes / t.total), 0)::bigint as total
     from deck.edit_bytes b join deck.doom d on d.id = b.deck
     cross join lateral (select sum(a.bytes) as total from deck.edit_bytes a where a.deck = b.deck) t
     where b.account = any($1) and t.total > 0`,
    [accounts],
  )
  const stored = each.reduce((sum, row) => sum + Number(row.stored), 0)
  return { stored, rows: each.reduce((sum, row) => sum + Number(row.rows), 0), charged: Number(charged.rows[0]!.total) }
}

async function played(made: readonly DeckId[], ops: readonly Op[]) {
  const runs = new Set<string>()
  for (const [at, step] of ops.entries()) {
    const deck = made[step.deck]!
    if (step.kind === "name") {
      const node = doom.nodeId(`n:${String(at)}`)
      await landed(deck, accounts[step.who]!, {
        once: `name-${String(at)}`,
        author: { kind: "person", id: "tab-1" },
        writes: [
          { node, prop: "type", value: "shape" },
          { node, prop: "parent", value: { id: startIds.slide, at: doom.orderKeyBetween(null, null) } },
          { node, prop: "name", value: step.words },
        ],
      })
    } else if (step.kind === "run") {
      const run = `run-${String(step.who)}-${deck}`
      await landed(deck, accounts[step.who]!, {
        once: `run-${String(at)}`,
        author: { kind: "agent", id: `agent-${String(step.who)}`, run },
        ...(runs.has(run) ? {} : { phase: "start" }),
        writes: [
          {
            node: startIds.title,
            prop: "box",
            value: { x: step.x, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false },
          },
          { node: startIds.subtitle, prop: "name", value: step.words },
        ],
      })
      runs.add(run)
    } else if (step.kind === "age") {
      const { rows } = await admin.query<{ rev: number }>("select rev from deck.doom where id = $1", [deck])
      await admin.query("update deck.doom_edit set landed = now() - interval '8 days' where deck = $1 and rev <= $2", [
        deck,
        Math.floor(step.share * rows[0]!.rev),
      ])
    } else while ((await trimHistory(decks, deck)).length > 0);
    if (at % 10 === 9) {
      const now = await counted(made)
      expect(now.stored).toBe(now.rows)
    }
  }
  return counted(made)
}

it(
  "keeps every deck's stored count equal to the bytes its edit rows hold, through saves and trims, in one measure",
  { timeout: 900_000 },
  async () => {
    let operations = 0
    await fc.assert(
      fc.asyncProperty(fc.array(op, { minLength: 400, maxLength: 400 }), async (ops) => {
        operations += ops.length
        const made = await opened()
        const end = await played(made, ops)
        expect(end.stored).toBe(end.rows)
        expect(Math.abs(end.charged - end.stored)).toBeLessThan(1)
      }),
      { numRuns: 25, endOnFailure: true },
    )
    expect(operations).toBe(10_000)
  },
)
