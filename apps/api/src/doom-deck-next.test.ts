import { randomBytes } from "node:crypto"
import { doomRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { DeckListen, openPool, type Mail } from "./index.js"
import { startIds } from "./doom/doom-start.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"

const mails: Mail[] = []
let base = ""
let admin = new Client()
let owner = ""
let other = ""
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "next-session")
  const deck = openPool(info.deck, "next-deck")
  const listen = new DeckListen(info.listen)
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  const served = await serve({
    session,
    deck,
    listen,
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    send: async (mail) => {
      mails.push(mail)
    },
  })
  base = served.base
  const named = randomBytes(4).toString("hex")
  owner = await signInByCode(base, mails, `next${named}@example.com`)
  other = await signInByCode(base, mails, `other${named}@example.com`)
  close = async () => {
    await served.close()
    await listen.close()
    await Promise.all([session.end(), deck.end(), admin.end()])
  }
})

afterAll(async () => {
  await close()
})

type Answer = Record<string, any>

const post = async (route: keyof typeof doomRoutes, body: unknown, cookie = owner) =>
  (await ask(base, "POST", doomRoutes[route].path, body, cookie)).json as Answer

async function made(): Promise<string> {
  const deck = `next${randomBytes(6).toString("hex")}`
  expect((await post("create", { deck })).ok).toBe(true)
  return deck
}

const words = (chars: string) => ({ chars, spans: [], paras: [{}], style: "body", resize: "height", alignV: "top" })
const text = doom.nodeId("n:1")
const edit = (once: string, ...writes: readonly object[]) => ({ once, author: { kind: "person", id: "tab" }, writes })
const placed = edit(
  "place",
  { node: text, prop: "type", value: "shape" },
  { node: text, prop: "parent", value: { id: startIds.slide, at: doom.orderKeyBetween(null, null) } },
  { node: text, prop: "text", value: words("One") },
)
const typed = (once: string, chars: string) => edit(once, { node: text, prop: "text", value: words(chars) })
const named = (once: string, name: string) => edit(once, { node: startIds.deck, prop: "name", value: name })
const on = (after: string | null, one: object) => ({ edit: one, after: [after] })

const log = async (deck: string) => {
  const { edits } = (await post("since", { deck, rev: 1 })) as { edits: Answer[] }
  return edits.map(({ once, rev }) => [once, rev])
}

describe("edits sent together", () => {
  it("land in order, each at its own revision, a later one on the words an earlier one typed", async () => {
    const deck = await made()
    const next = [on("place", typed("two", "Two")), on("two", typed("three", "Three")), on(null, named("name", "Deck"))]
    expect(await post("edit", { deck, edit: placed, next })).toMatchObject({ ok: true, rev: 5, next: true })
    expect(await log(deck)).toEqual([
      ["place", 2],
      ["two", 3],
      ["three", 4],
      ["name", 5],
    ])
    const { fold } = await post("open", { deck })
    expect(fold.nodes[text].text.chars).toBe("Three")
  })

  it("land once when the same request is sent again, alone or beside itself", async () => {
    const deck = await made()
    const next = [on("place", typed("two", "Two")), on("two", typed("three", "Three")), on(null, named("name", "Deck"))]
    const body = { deck, edit: placed, next }
    const answers = await Promise.all([post("edit", body), post("edit", body), post("edit", body)])
    expect(answers.map((answer) => [answer.ok, answer.rev])).toEqual([
      [true, 5],
      [true, 5],
      [true, 5],
    ])
    expect(await post("edit", body)).toMatchObject({ ok: true, rev: 5 })
    expect(await log(deck)).toHaveLength(4)
  })

  it("stop at the first refusal, keep what landed, and leave the refused edit to be told when it is sent alone", async () => {
    const deck = await made()
    expect((await post("edit", { deck, edit: placed })).ok).toBe(true)
    expect(
      (
        await post("edit", {
          deck,
          edit: { ...typed("theirs", "Theirs"), writes: [{ ...typed("", "Theirs").writes[0], base: 2 }] },
        })
      ).ok,
    ).toBe(true)
    const stale = edit("mine", { node: text, prop: "text", value: words("Mine"), base: 2 })
    const next = [on(null, stale), on(null, named("after", "After"))]
    expect(await post("edit", { deck, edit: named("before", "Before"), next })).toMatchObject({ ok: true, rev: 4 })
    expect((await log(deck)).map(([once]) => once)).toEqual(["place", "theirs", "before"])
    expect(await post("edit", { deck, edit: stale })).toMatchObject({ ok: false, refusal: "edit", refused: "stale" })
  })

  it("are refused as one edit is for a person who cannot edit the deck, and for another person's name on an edit", async () => {
    const deck = await made()
    const next = [on(null, named("two", "Two"))]
    expect(await post("edit", { deck, edit: named("one", "One"), next }, other)).toMatchObject({
      ok: false,
      refusal: "owner",
    })
    const agent = { ...named("two", "Two"), author: { kind: "agent", id: "aira", run: "r" } }
    expect(await post("edit", { deck, edit: named("one", "One"), next: [on(null, agent)] })).toMatchObject({
      ok: true,
      rev: 2,
    })
    expect((await log(deck)).map(([once]) => once)).toEqual(["one"])
  })
})
