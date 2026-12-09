import { randomBytes } from "node:crypto"
import { doomRoutes, readDeckId, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { beforeAll, expect, it } from "vitest"

import { startIds } from "./doom/doom-start.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"

let base = ""
let cookie = ""
const person: doom.Author = { kind: "person", id: "tab" }
const [block, group, value] = [doom.nodeId("t:1"), doom.nodeId("t:2"), doom.nodeId("t:3")]
const at = (id: doom.NodeId) => ({ id, at: doom.orderKeyBetween(null, null) })
const box = (x: number) => ({ x, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false })
const origin = { block: "kpi", props: { value: "42" } }

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "detach-session")
  const decks = openPool(info.deck, "detach-deck")
  const listen = new DeckListen(info.listen)
  const mails: Mail[] = []
  const served = await serve({
    session,
    deck: decks,
    listen,
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    send: async (mail) => {
      mails.push(mail)
    },
  })
  base = served.base
  cookie = await signInByCode(base, mails, "owner@example.com")
  return async () => {
    await served.close()
    await listen.close()
    await Promise.all([session.end(), decks.end()])
  }
})

const post = (route: keyof typeof doomRoutes, body: unknown) => ask(base, "POST", doomRoutes[route].path, body, cookie)

const send = async (deck: DeckId, writes: readonly doom.Write[], readBase?: number) =>
  (
    await post("edit", {
      deck,
      edit: { once: crypto.randomUUID(), author: person, writes, ...(readBase === undefined ? {} : { readBase }) },
    })
  ).json as { readonly rev: number }

async function placed(): Promise<DeckId> {
  const id = readDeckId(`detach${randomBytes(6).toString("hex")}`)
  if (!id.ok) throw new Error("invalid deck id")
  expect((await post("create", { deck: id.deck })).json).toMatchObject({ ok: true })
  await send(id.deck, [
    { node: block, prop: "type", value: "frame" },
    { node: block, prop: "parent", value: at(startIds.slide) },
    { node: block, prop: "box", value: box(0) },
    { node: block, prop: "origin", value: origin },
    { node: group, prop: "type", value: "frame" },
    { node: group, prop: "parent", value: at(block) },
    { node: value, prop: "type", value: "shape" },
    { node: value, prop: "parent", value: at(group) },
    { node: value, prop: "box", value: box(0) },
  ])
  return id.deck
}

async function originOf(deck: DeckId) {
  const opened = doomRoutes.open.result((await post("open", { deck })).json)
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  return doom.propOf(opened.fold.nodes.get(block), "origin")
}

it("detaches a block when a layer deep in it is resized by an edit sent without the detach, unless the edit read the deck", async () => {
  const deck = await placed()
  await send(deck, [{ node: value, prop: "box", value: box(40) }])
  expect(await originOf(deck)).toBeUndefined()
  const log = doomRoutes.since.result((await post("since", { deck, rev: 1 })).json)
  if (!log.ok) throw new Error(JSON.stringify(log))
  expect((log.edits.at(-1) as doom.Edit).writes).toContainEqual({ node: block, prop: "origin", value: null })
  const read = await placed()
  const { rev } = await send(read, [{ node: startIds.slide, prop: "name", value: "Read" }])
  await send(read, [{ node: value, prop: "box", value: box(40) }], rev)
  expect(await originOf(read)).toEqual(origin)
})
