import { randomBytes } from "node:crypto"
import { doomRoutes, mcpRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { machineScene } from "@airdesign/taste/testing"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, expect, it } from "vitest"

import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

const mails: Mail[] = []
let base = ""
let cookie = ""
let deckPool: ReturnType<typeof openPool> | undefined
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "undo-large-session")
  const deck = openPool(info.deck, "undo-large-deck")
  deckPool = deck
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
  cookie = await signInByCode(base, mails, `large${randomBytes(4).toString("hex")}@example.com`)
  close = async () => {
    await served.close()
    await listen.close()
    await Promise.all([session.end(), deck.end()])
  }
})

afterAll(async () => {
  await close()
})

async function connectAgent() {
  const client = new McpClient({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(mcpRoutes.mcp.path, base), { requestInit: { headers: { cookie } } }),
  )
  const call = async (name: string, args: Record<string, unknown>) => {
    const { structuredContent } = await client.callTool({ name: `airdesign_${name}`, arguments: args })
    return structuredContent as Record<string, unknown>
  }
  return { client, call }
}

async function layersOf(deck: unknown): Promise<number> {
  const answer = (await ask(base, "POST", doomRoutes.open.path, { deck }, cookie)).json as { fold?: unknown }
  const fold = doom.readFold(answer.fold)
  if (fold === undefined) throw new Error("Unable to open the deck")
  return fold.nodes.size
}

async function largestEdit(deck: unknown): Promise<number> {
  const { rows } = await deckPool!.query<{ bytes: number }>(
    "select max(octet_length(edit::text)) as bytes from deck.doom_edit where deck = $1",
    [deck],
  )
  return rows[0]!.bytes
}

it("undoes and redoes an agent's run that drew or turned a machine larger than one request", async () => {
  const { client, call } = await connectAgent()
  try {
    const { deck } = await call("execute", { script: "createDeck()" })
    const slide = await call("execute", { deck, script: 'insert({ kind: "slide" })' })
    await call("stop_run", { deck, runId: slide.runId })
    const empty = await layersOf(deck)

    const drawn = await call("execute", {
      deck,
      script: `insert({ kind: "block", block: "figure", parent: "${String(slide.result)}", ...${JSON.stringify(machineScene)} })`,
    })
    expect(drawn).toMatchObject({ ok: true })
    await call("stop_run", { deck, runId: drawn.runId })
    const full = await layersOf(deck)
    expect(await largestEdit(deck)).toBeGreaterThan(doom.limits.body)

    for (const round of [1, 2]) {
      const undone = await call("undo_run", { deck, runId: drawn.runId })
      expect(undone, `undo ${String(round)}`).toMatchObject({ ok: true })
      expect(await layersOf(deck)).toBe(empty)
      expect(await call("undo_run", { deck, runId: drawn.runId, redo: true })).toMatchObject({ ok: true })
      expect(await layersOf(deck)).toBe(full)
      const followed = (await ask(base, "POST", doomRoutes.since.path, { deck, rev: undone.rev }, cookie)).json as {
        edits?: readonly { readonly writes: readonly unknown[] }[]
      }
      expect(followed.edits?.length).toBe(1)
      expect(followed.edits?.[0]?.writes.length).toBeGreaterThan(full - empty)
      expect(await call("undo_run", { deck, runId: drawn.runId, redo: true })).toMatchObject({ ok: false })
      expect(await layersOf(deck)).toBe(full)
    }

    const turned = await call("execute", {
      deck,
      script: `update({ target: "${String(drawn.result)}", props: { camera: { azimuth: 30, elevation: 40 } } })`,
    })
    expect(turned).toMatchObject({ ok: true })
    await call("stop_run", { deck, runId: turned.runId })
    expect(await call("undo_run", { deck, runId: turned.runId })).toMatchObject({ ok: true })
    const answer = (await ask(base, "POST", doomRoutes.open.path, { deck }, cookie)).json as { fold?: unknown }
    const fold = doom.readFold(answer.fold)!
    const origin = doom.propOf(fold.nodes.get(doom.nodeId(String(drawn.result))), "origin")
    expect((origin?.props as { camera?: unknown }).camera).toEqual(machineScene.camera)
  } finally {
    await client.close()
  }
}, 120_000)
