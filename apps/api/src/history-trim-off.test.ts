import { randomBytes } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import path from "node:path"

import { doomRoutes } from "@airdesign/catalog"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { startIds } from "./doom/doom-start.js"
import { countOldHistory, oldHistoryLine, oldHistoryStopped } from "./doom/history-trim.js"
import { startApi } from "./start-api.js"

const mails: Mail[] = []
let info: Awaited<ReturnType<typeof postgresInfo>>
let admin = new Client()
let base = ""
let cookie = ""
let close = async () => {}

const person = { kind: "person", id: "tab-1" }
const box = (x: number) => ({ x, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false })
const countLine =
  /^History older than 7 days, kept while trimming is off: agent edit \d+ rows \d+ bytes \d+ decks, person edit \d+ rows \d+ bytes \d+ decks, run undo \d+ rows \d+ bytes \d+ decks, in all \d+ rows \d+ bytes \d+ decks$/

beforeAll(async () => {
  info = await postgresInfo()
  const session = openPool(info.session, "trim-off-session")
  const deck = openPool(info.deck, "trim-off-deck")
  const listen = new DeckListen(info.listen)
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  const served = await serve({
    session,
    deck,
    listen,
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    send: async (mail) => void mails.push(mail),
    trimHistory: false,
  })
  base = served.base
  cookie = await signInByCode(base, mails, `trimoff${randomBytes(4).toString("hex")}@example.com`)
  close = async () => {
    await served.close()
    await listen.close()
    await Promise.all([session.end(), deck.end(), admin.end()])
  }
})

afterAll(async () => {
  await close()
})

const post = async (path: string, body: unknown) =>
  (await ask(base, "POST", path, body, cookie)).json as Record<string, unknown>

const moved = (deck: string, once: string, x: number) =>
  post(doomRoutes.edit.path, {
    deck,
    edit: { once, author: person, writes: [{ node: startIds.title, prop: "box", value: box(x) }] },
  })

const stored = async (deck: string) => ({
  edits: (
    await admin.query(
      "select rev, once, edit::text as edit, replaced::text as replaced, landed from deck.doom_edit where deck = $1 order by rev",
      [deck],
    )
  ).rows,
  trimmed: (await admin.query("select trimmed from deck.doom where id = $1", [deck])).rows,
})

async function agedDeck() {
  const deck = `trimoff${randomBytes(6).toString("hex")}`
  expect(await post(doomRoutes.create.path, { deck })).toMatchObject({ ok: true })
  for (let at = 0; at < 4; at += 1) expect(await moved(deck, `old-${String(at)}`, at)).toMatchObject({ ok: true })
  await admin.query("update deck.doom_edit set landed = now() - interval '8 days' where deck = $1", [deck])
  return deck
}

it("changes no byte of any stored edit when a deck with edits 8 days old is saved while trimming is off", async () => {
  const deck = await agedDeck()
  const before = await stored(deck)

  expect(await moved(deck, "fresh-1", 50)).toMatchObject({ ok: true })
  expect(await moved(deck, "fresh-2", 60)).toMatchObject({ ok: true })

  const after = await stored(deck)
  expect(after.trimmed).toEqual([{ trimmed: 0 }])
  expect(after.edits.slice(0, before.edits.length)).toEqual(before.edits)
  expect(after.edits).toHaveLength(before.edits.length + 2)
})

it("prints no count when no history is older than 7 days, so a fresh start ends with its ready line", () => {
  expect(oldHistoryLine([])).toBeUndefined()
  expect(oldHistoryLine([{ kind: null, rows: "0", bytes: "0", decks: "0" }])).toBeUndefined()
  expect(
    oldHistoryLine([
      { kind: "person edit", rows: "4", bytes: "900", decks: "1" },
      { kind: null, rows: "4", bytes: "900", decks: "1" },
    ]),
  ).toBe(
    "History older than 7 days, kept while trimming is off: agent edit 0 rows 0 bytes 0 decks, person edit 4 rows 900 bytes 1 decks, run undo 0 rows 0 bytes 0 decks, in all 4 rows 900 bytes 1 decks",
  )
})

it("stops the count past its time and says so in one line", async () => {
  const lines: string[] = []
  await admin.query("begin")
  try {
    await admin.query("lock table deck.doom_edit in access exclusive mode")
    await countOldHistory(info.deck, (line) => lines.push(line), 200)
  } finally {
    await admin.query("rollback")
  }
  expect(lines).toEqual([oldHistoryStopped(200)])
})

it("prints the count of old history once after it starts listening, and answers a request while the count waits", async () => {
  const deck = await agedDeck()
  const own = (await admin.query("select count(*)::integer as n from deck.doom_edit where deck = $1", [deck])).rows[0]
    .n as number
  const folder = mkdtempSync(path.join(tmpdir(), "trim-off-files-"))
  const lines: string[] = []
  let counted = () => {}
  const printed = new Promise<void>((resolve) => {
    counted = resolve
  })
  await admin.query("begin")
  await admin.query("lock table deck.doom_edit in access exclusive mode")
  const started = startApi(
    {
      SESSION_DATABASE_URL: info.session,
      DECK_DATABASE_URL: info.deck,
      LISTEN_DATABASE_URL: info.listen,
      FILES_FOLDER: folder,
      FONT_LIBRARY: "off",
      HISTORY_TRIM: "off",
      AIRA_ANTHROPIC_KEY: "test-key-not-real",
      AIRA_USER_SECRET: "test-user-secret-not-real-0123456789abcdef",
    },
    (_stream, line) => {
      lines.push(line)
      if (line.startsWith("History older than")) counted()
    },
  )
  if ("refusal" in started) throw new Error(started.refusal)
  try {
    await new Promise<void>((resolve) => started.server.listen(0, "127.0.0.1", resolve))
    const port = (started.server.address() as AddressInfo).port
    const health = await fetch(`http://127.0.0.1:${String(port)}/health`)
    expect(health.status).toBe(200)
    expect(lines.filter((line) => line.startsWith("History older than"))).toEqual([])
    await admin.query("commit")
    await printed
    const count = lines.filter((line) => line.startsWith("History older than"))
    expect(count).toHaveLength(1)
    expect(count[0]).toMatch(countLine)
    expect(count[0]).not.toContain(deck)
    const all = /in all (\d+) rows/.exec(count[0]!)
    expect(Number(all?.[1])).toBeGreaterThanOrEqual(own)
    const trimmed = "select count(*)::integer as n from deck.doom_edit where deck = $1 and edit ? 'trimmed'"
    expect((await admin.query(trimmed, [deck])).rows).toEqual([{ n: 0 }])
  } finally {
    await admin.query("rollback").catch(() => undefined)
    await started.stop()
    rmSync(folder, { recursive: true, force: true })
  }
})
