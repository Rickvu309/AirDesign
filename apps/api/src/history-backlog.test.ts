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
import { trimBacklog, trimOff, trimOldHistory } from "./doom/history-backlog.js"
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

async function heavyDeck(order: string, edits: number) {
  const deck = await agedDeck(order, 1)
  const { rows } = await admin.query<{ top: number }>("select rev as top from deck.doom where id = $1", [deck])
  const picture = randomBytes(300_000).toString("base64")
  await admin.query(
    `insert into deck.doom_edit (deck, rev, once, edit, landed)
     select $1, $2 + n, 'heavy-' || n, jsonb_build_object('author', $3::jsonb, 'writes', jsonb_build_array($4::text)), now()
     from generate_series(1, $5) n`,
    [deck, rows[0]!.top, JSON.stringify(person), picture, edits],
  )
  await admin.query("update deck.doom set rev = rev + $2 where id = $1", [deck, edits])
  await admin.query("update deck.doom_edit set landed = now() - interval '9 days' where deck = $1", [deck])
  return deck
}

const whole = async (deck: string) =>
  (
    await admin.query<{ n: number }>(
      "select count(*)::integer as n from deck.doom_edit where deck = $1 and not edit ? 'trimmed'",
      [deck],
    )
  ).rows[0]!.n

it("trims a deck whose edits hold pictures, though 200 of them never fit in one call", async () => {
  const deck = await heavyDeck("d", 120)

  await ran({ apply: true, rows: 100_000 })

  expect(await whole(deck)).toBe(0)
})

it("trims every old edit on a connection of its own and says how much in one line, and says nothing when none is old", async () => {
  const deck = await heavyDeck("e", 5)
  const { deck: url } = await postgresInfo()
  const lines: string[] = []

  await trimOldHistory(url, (line) => lines.push(line)).done
  expect(await whole(deck)).toBe(0)
  expect(lines).toHaveLength(1)
  expect(lines[0]).toMatch(/in all: \d+ rows, \d+\.\d MB from \d+ decks?$/)
  expect(lines[0]).not.toContain(deck)

  await trimOldHistory(url, (line) => lines.push(line)).done
  expect(lines).toHaveLength(1)
})

it("stops a daily trim without an error when the server stops", async () => {
  const deck = await heavyDeck("f", 60)
  const { deck: url } = await postgresInfo()
  const lines: string[] = []

  const trimming = trimOldHistory(url, (line) => lines.push(line))
  await trimming.stop()
  await trimming.done

  expect(lines).toEqual([])
  expect(await whole(deck)).toBeGreaterThan(0)
  await trimOldHistory(url, (line) => lines.push(line)).done
  expect(await whole(deck)).toBe(0)
})

it("goes on with the other decks when one cannot be trimmed, and says how many it left", async () => {
  const broken = await heavyDeck("g", 1)
  await admin.query("update deck.doom_edit set edit = jsonb_set(edit, '{writes}', '1') where deck = $1", [broken])
  const later = await heavyDeck("h", 2)

  const lines = await ran({ apply: true, rows: 100_000 })

  expect(await whole(later)).toBe(0)
  expect(await whole(broken)).toBeGreaterThan(0)
  expect(lines.at(-1)).toBe("Not trimmed because of an error or the time limit: 1 deck.")
  await admin.query("delete from deck.doom where id = $1", [broken])
})

it("says a deck was left out on a day when nothing else was trimmed", async () => {
  const broken = await heavyDeck("i", 1)
  await admin.query("update deck.doom_edit set edit = jsonb_set(edit, '{writes}', '1') where deck = $1", [broken])
  await ran({ apply: true, rows: 100_000 })
  const { deck: url } = await postgresInfo()
  const lines: string[] = []

  await trimOldHistory(url, (line) => lines.push(line)).done

  expect(lines).toHaveLength(1)
  expect(lines[0]).toContain("Not trimmed because of an error or the time limit: 1 deck.")
  await admin.query("delete from deck.doom where id = $1", [broken])
})

it("counts a deck another transaction holds past every bound, and trims it once it is free", async () => {
  const held = await heavyDeck("j", 1)
  await admin.query("begin")
  await admin.query("select 1 from deck.doom where id = $1 for update", [held])
  const lines = await ran({ apply: true, rows: 100_000 })
  await admin.query("rollback")

  expect(lines.at(-1)).toBe("Not trimmed because of an error or the time limit: 1 deck.")
  await ran({ apply: true, rows: 100_000 })
  expect(await whole(held)).toBe(0)
}, 20_000)

const firstTrimmed = async (deck: string) => {
  await expect.poll(() => whole(deck), { interval: 5, timeout: 10_000 }).toBe(0)
}

it("names no deck as failed when the server stops part way", async () => {
  const first = await agedDeck("k1", 1)
  const later = [await heavyDeck("k2", 60), await heavyDeck("k3", 60)]
  await admin.query("update deck.doom_edit set landed = now() - interval '9 days' where deck = $1", [first])
  const { deck: url } = await postgresInfo()
  const lines: string[] = []

  const trimming = trimOldHistory(url, (line) => lines.push(line))
  await firstTrimmed(first)
  await trimming.stop()
  await trimming.done

  expect(await whole(later[1]!)).toBeGreaterThan(0)
  expect(lines).toHaveLength(1)
  expect(lines[0]).not.toContain("Not trimmed")
  await ran({ apply: true, rows: 100_000 })
})

it("fails the run when its connection is lost", async () => {
  const first = await agedDeck("l1", 1)
  await heavyDeck("l2", 60)
  await admin.query("update deck.doom_edit set landed = now() - interval '9 days' where deck = $1", [first])
  const { deck: url } = await postgresInfo()
  const lines: string[] = []

  const failing = expect(trimOldHistory(url, (line) => lines.push(line)).done).rejects.toThrow()
  await firstTrimmed(first)
  await admin.query("select pg_terminate_backend(pid) from pg_stat_activity where application_name = 'history-trim'")

  await failing
  expect(lines).toEqual([])
  await ran({ apply: true, rows: 100_000 })
})

it("answers a database address it cannot use as a failed run, not a crash", async () => {
  const trimming = trimOldHistory("postgres://localhost/none?sslrootcert=/no/such/file", () => undefined)

  await expect(trimming.done).rejects.toThrow()
  await trimming.stop()
})
