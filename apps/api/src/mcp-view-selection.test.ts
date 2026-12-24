import { randomBytes } from "node:crypto"

import { viewTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

describe("the selection in a chat view, when the chat never cancels a wait", () => {
  const mails: Mail[] = []
  let base = ""
  let close = async () => {}

  beforeAll(async () => {
    const info = await postgresInfo()
    const session = openPool(info.session, "mcp-view-selection-session")
    const deck = openPool(info.deck, "mcp-view-selection-deck")
    const listen = new DeckListen(info.listen)
    const api = await serve({
      publicOrigin: "https://app.example",
      siteOrigin: "https://site.example",
      session,
      deck,
      listen,
      viewHold: 1_500,
      send: async (mail) => void mails.push(mail),
    })
    base = api.base
    close = async () => {
      await api.close()
      await listen.close()
      await session.end()
      await deck.end()
    }
  })

  afterAll(async () => {
    await close()
  })

  it("reaches an agent when a layer is selected, cleared and selected again after an edit, until the view closes", async () => {
    const cookie = await signInByCode(base, mails, `selects${randomBytes(4).toString("hex")}@example.com`)
    const client = new Client({ name: "airdesign-test", version: "0.0.0" })
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { cookie } } }),
    )
    const call = async (name: string, args: Record<string, unknown>) =>
      (await client.callTool({ name, arguments: args })).structuredContent as Record<string, unknown>
    try {
      const { deck } = await call("airdesign_execute", { script: 'createDeck({ name: "Held" })' })
      const opened = await call(viewTools.open, { deck })
      const [slide] = doom.slidesOf(doom.readFold(opened.fold)!).map((each) => each.id)
      const insert = async (text: string) =>
        call("airdesign_execute", {
          deck,
          script: `insert({ parent: ${JSON.stringify(slide)}, kind: "text", text: ${JSON.stringify(text)} })`,
        })
      const wait = async (rev: unknown, ids: readonly unknown[]) =>
        call(viewTools.since, { deck, rev, wait: true, selection: { slide, ids } })
      const choose = async (rev: unknown, ids: readonly unknown[]) => {
        await call(viewTools.since, { deck, rev, wait: false, selection: { slide, ids } })
        return { held: wait(rev, ids) }
      }
      const openDeck = async () => (await call("airdesign_get_app_state", {})).openDeck
      const reads = async (ids: readonly unknown[]) =>
        expect.poll(openDeck, { interval: 20 }).toMatchObject({ deck, selection: { slide, ids } })

      const { result: layer, rev } = await insert("Churn fell")
      const selected = await choose(rev, [layer])
      await reads([layer])
      const cleared = await choose(rev, [])
      await reads([])
      const { rev: edited } = await insert("Sales grew")
      await Promise.all([selected.held, cleared.held])
      const renewed = wait(edited, [])
      await reads([])
      const again = await choose(edited, [layer])
      await reads([layer])
      await Promise.all([renewed, again.held])
      await expect.poll(openDeck, { interval: 20 }).toBeNull()
    } finally {
      await client.close()
    }
  })
})
