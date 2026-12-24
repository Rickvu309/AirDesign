import { randomBytes } from "node:crypto"
import { doomRoutes, mcpRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { style, variablesOf } from "@airdesign/taste"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, expect, it } from "vitest"

import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

const mails: Mail[] = []
let base = ""
let cookie = ""
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "undo-style-session")
  const deck = openPool(info.deck, "undo-style-deck")
  const listen = new DeckListen(info.listen)
  const served = await serve({
    session,
    deck,
    listen,
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    send: async (mail) => void mails.push(mail),
  })
  base = served.base
  cookie = await signInByCode(base, mails, `style${randomBytes(4).toString("hex")}@example.com`)
  close = async () => {
    await served.close()
    await listen.close()
    await Promise.all([session.end(), deck.end()])
  }
})

afterAll(async () => {
  await close()
})

const wide = { w: 1920, h: 1080, product: "deck" as const }
const radiusOf = (name: string) => variablesOf(style(name)!.theme, wide)["radius.card"]

async function connectAgent() {
  const client = new McpClient({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(mcpRoutes.mcp.path, base), { requestInit: { headers: { cookie } } }),
  )
  const call = async (name: string, args: Record<string, unknown>) => {
    const { structuredContent: answer } = await client.callTool({ name: `airdesign_${name}`, arguments: args })
    if (typeof answer !== "object" || answer === null || !("ok" in answer) || answer.ok !== true)
      throw new Error(JSON.stringify(answer))
    return answer as Record<string, unknown>
  }
  return { client, call }
}

async function opened(deck: unknown) {
  const answer = (await ask(base, "POST", doomRoutes.open.path, { deck }, cookie)).json as { fold?: unknown }
  const fold = doom.readFold(answer.fold)
  if (fold === undefined) throw new Error("Unable to open the deck")
  const { theme, size, values } = doom.deckOf(fold)
  return { fold, stale: doom.staleBindings(fold, variablesOf(theme, size, values)) }
}

async function savedIn(deck: unknown, name: string) {
  const { fold } = await opened(deck)
  const writes = [{ node: doom.deckNode(fold)!.id, prop: "theme", value: style(name)!.theme }]
  const edit = { once: `saved-in-${name}-${String(fold.rev)}`, author: { kind: "person", id: "tab" }, writes }
  const answer = (await ask(base, "POST", doomRoutes.edit.path, { deck, edit }, cookie)).json as { ok?: unknown }
  if (answer.ok !== true) throw new Error(JSON.stringify(answer))
}

it("brings a deleted card back in the new style and bound when the server undoes the agent's run", async () => {
  const { client, call } = await connectAgent()
  try {
    const { deck } = await call("execute", { script: "createDeck()" })
    await savedIn(deck, "consulting")
    const made = await call("execute", {
      deck,
      script: `insert({ parent: get().slides[0], kind: "frame", radius: "{radius.card}", box: { x: 0, y: 0, w: 400, h: 300 } })`,
    })
    const id = doom.readNodeId(made.result)!
    const deleted = await call("execute", { deck, script: `remove({ targets: ["${id}"] })` })
    await call("execute", { deck, script: 'variables({ style: "house" })' })
    await call("undo_run", { deck, runId: deleted.runId })
    const { fold, stale } = await opened(deck)
    expect(doom.propOf(fold.nodes.get(id), "radius")).toBe(radiusOf("house"))
    expect(doom.propOf(fold.nodes.get(id), "bound")).toEqual({ radius: "radius.card" })
    expect(stale).toEqual([])
  } finally {
    await client.close()
  }
})

it("redoes a block an undo took away in the style the deck has now", async () => {
  const { client, call } = await connectAgent()
  try {
    const { deck } = await call("execute", { script: "createDeck()" })
    await savedIn(deck, "consulting")
    const slide = doom.readNodeId((await call("execute", { deck, script: 'insert({ kind: "slide" })' })).result)
    const inserted = await call("execute", {
      deck,
      script: `insert({ parent: ${JSON.stringify(slide)}, kind: "block", block: "recommendation" })`,
    })
    await call("undo_run", { deck, runId: inserted.runId })
    await call("execute", { deck, script: 'variables({ style: "house" })' })
    await call("undo_run", { deck, runId: inserted.runId, redo: true })
    const { fold, stale } = await opened(deck)
    const block = doom.descendantsOf(fold, slide!).filter((node) => doom.propOf(node, "bound") !== undefined)
    expect(block.length).toBeGreaterThan(0)
    expect(stale).toEqual([])
  } finally {
    await client.close()
  }
})

it("brings a deleted card and block back at the deck's own values an agent set, still bound and linked, and a style switch keeps them", async () => {
  const { client, call } = await connectAgent()
  try {
    const { deck } = await call("execute", { script: "createDeck()" })
    await savedIn(deck, "consulting")
    const slide = doom.readNodeId((await call("execute", { deck, script: 'insert({ kind: "slide" })' })).result)!
    const made = await call("execute", {
      deck,
      script: `const card = insert({ parent: ${JSON.stringify(slide)}, kind: "frame", layout: "row", radius: "{radius.card}", gap: "{gap.group}", box: { x: 0, y: 0, w: 400, h: 300 } }); const block = insert({ parent: ${JSON.stringify(slide)}, kind: "block", block: "recommendation" }); [card, block]`,
    })
    const [card, block] = made.result as [doom.NodeId, doom.NodeId]
    const origin = doom.propOf((await opened(deck)).fold.nodes.get(block), "origin")
    expect(origin).toBeDefined()
    const deleted = await call("execute", { deck, script: `remove({ targets: ["${card}", "${block}"] })` })
    const own = { "radius.card": 13, "gap.group": 40 }
    await call("execute", { deck, script: `variables({ values: ${JSON.stringify(own)} })` })
    await call("undo_run", { deck, runId: deleted.runId })
    const back = await opened(deck)
    const cardNode = back.fold.nodes.get(card)
    expect(doom.propOf(cardNode, "radius")).toBe(13)
    expect((doom.propOf(cardNode, "layout") as { gap?: unknown }).gap).toBe(40)
    expect(doom.propOf(cardNode, "bound")).toEqual({ radius: "radius.card", "layout.gap": "gap.group" })
    expect(doom.propOf(back.fold.nodes.get(block), "origin")).toEqual(origin)
    expect(doom.propOf(back.fold.nodes.get(block), "hand")).toEqual({ block: true })
    expect([...back.fold.nodes.values()].filter((node) => node.id !== block && "hand" in node)).toEqual([])
    expect(back.stale).toEqual([])
    await call("execute", { deck, script: 'variables({ style: "editorial" })' })
    const switched = await opened(deck)
    expect(doom.deckOf(switched.fold).values).toEqual(own)
    expect(doom.propOf(switched.fold.nodes.get(card), "radius")).toBe(13)
    expect(doom.propOf(switched.fold.nodes.get(block), "origin")).toBeDefined()
    expect(switched.stale).toEqual([])
  } finally {
    await client.close()
  }
})
