import { randomBytes } from "node:crypto"
import { readDeckId } from "@airdesign/catalog"
import type * as doom from "@airdesign/doom"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { openPool } from "./index.js"
import type { Sql } from "./platform/pool.js"
import { postgresInfo } from "./testing/harness.js"
import { createDoom, editDoom } from "./doom/doom-deck.js"
import { startIds } from "./doom/doom-start.js"
import { trimBacklog, trimOff } from "./doom/history-backlog.js"
import { standIn } from "./testing/stand-in.js"

let admin = new Client()
let decks: Sql = admin
const email = `backlog${randomBytes(4).toString("hex")}@example.com`
const person: doom.Author = { kind: "person", id: "tab-1" }
const agent: doom.Author = { kind: "agent", id: "aira", run: "run-1" }

beforeAll(async () => {
  const info = await postgresInfo()
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  decks = openPool(info.deck, "history-backlog")
  await admin.query("insert into session.account (email) values ($1)", [email])
})

afterAll(async () => {
  await (decks as ReturnType<typeof openPool>).end()
  await admin.end()
})

async function agedDeck(order: string, edits: number) {
  const named = readDeckId(`backlog${order}${randomBytes(6).toString("hex")}`)
  if (!named.ok) throw new Error("bad deck id")
  await createDoom(decks, { deck: named.deck }, email)
  for (let at = 0; at < edits; at += 1)
    await editDoom(
      decks,
      {
        deck: named.deck,
        edit: {
          once: `e-${String(at)}`,
          author: at === 0 ? agent : person,
          ...(at === 0 ? { phase: "start" } : {}),
          writes: [{ node: startIds.title, prop: "name", value: `Title ${String(at)}` }],
        },
      },
      standIn(email, at === 0 ? agent : person),
    )
  await editDoom(
    decks,
    {
      deck: named.deck,
      edit: { once: "fresh", author: person, writes: [{ node: startIds.title, prop: "name", value: "Fresh" }] },
    },
    standIn(email, person),
  )
  await admin.query(
    "update deck.doom_edit set landed = now() - interval '9 days' where deck = $1 and once <> 'fresh'",
    [named.deck],
  )
  return named.deck
}

const ran = async (options: { apply: boolean; rows: number }, on = true) => {
  const lines: string[] = []
  await trimBacklog(decks, { ...options, on }, (line) => lines.push(line))
  return lines
}

const logged = async (deck: string) =>
  (await admin.query("select rev, once, edit, replaced from deck.doom_edit where deck = $1 order by rev", [deck])).rows

it("counts in a dry run what a real run trims, trims within its row bound, and carries on when run again", async () => {
  const one = await agedDeck("a", 3)
  const two = await agedDeck("b", 2)
  const before = [await logged(one), await logged(two)]

  const dry = await ran({ apply: false, rows: 1 })
  expect(dry[0]).toBe("Dry run: edit history older than 7 days that a real run would trim. Nothing changes.")
  expect(dry.slice(1)).toEqual([
    expect.stringMatching(/^agent edit: 2 rows, \d+\.\d MB from 2 decks$/),
    expect.stringMatching(/^person edit: 5 rows, \d+\.\d MB from 2 decks$/),
    expect.stringMatching(/^in all: 7 rows, \d+\.\d MB from 2 decks$/),
  ])
  expect([await logged(one), await logged(two)]).toEqual(before)

  const bounded = await ran({ apply: true, rows: 4 })
  expect(bounded[0]).toBe("Trimming edit history older than 7 days, at most 4 rows this run.")
  expect(bounded.at(-2)).toMatch(/^in all: 4 rows, /)
  expect(bounded.at(-1)).toBe("Stopped at the row bound. Run again to carry on.")

  const rest = await ran({ apply: true, rows: 100 })
  expect(rest.at(-1)).toMatch(/^in all: 3 rows, \d+\.\d MB from 1 deck$/)
  expect((await ran({ apply: false, rows: 1 })).at(-1)).toBe("in all: 0 rows, 0.0 MB from 0 decks")
  for (const deck of [one, two])
    expect((await logged(deck)).filter(({ edit }) => edit.trimmed !== true).map(({ once }) => once)).toEqual(["fresh"])
})

it("refuses to apply while trimming is off, says why, and changes nothing", async () => {
  const deck = await agedDeck("c", 2)
  const before = await logged(deck)

  expect(await ran({ apply: true, rows: 100 }, false)).toEqual([trimOff])
  expect(await logged(deck)).toEqual(before)
})
