import { createHash, randomBytes } from "node:crypto"
import { readFileSync } from "node:fs"

import { stampFormat, stampedFormat, viewTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { fontShelf, shelfFolder } from "../../../tooling/pdf/font-shelf.mjs"
import { FontSource } from "./platform/font-source.js"
import { DeckScreenshots } from "./doom/deck-screenshots.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { PausedPictures } from "./testing/paused-pictures.js"
import { DeckListen, openPool, type Mail, type OriginalUpload, type Sql } from "./index.js"
import { LocalOriginalStore } from "./platform/local-original-store.js"

const origins = { publicOrigin: "https://app.example", siteOrigin: "https://site.example" }
const shot = Buffer.from("a slide painted in the chat").toString("base64")
const image = readFileSync(new URL("../../../tests/fixtures/logos/png-mark-1x1.png", import.meta.url))
const imageHash = createHash("sha256").update(image).digest("hex")
const store = new LocalOriginalStore()

type Opened = { readonly ok: true; readonly deck: string; readonly rev: number; readonly fold: unknown }
type Block = { readonly type: string; readonly data?: string }

describe("the deck view in a chat holds the painter lease and answers an agent's screenshot", () => {
  const mails: Mail[] = []
  const pictures = new PausedPictures()
  let base = ""
  let close = async () => {}

  beforeAll(async () => {
    const info = await postgresInfo()
    const session = openPool(info.session, "mcp-view-session")
    const pool: Sql = openPool(info.deck, "mcp-view-deck")
    const listen = new DeckListen(info.listen)
    const api = await serve({
      ...origins,
      session,
      deck: pool,
      listen,
      screenshots: new DeckScreenshots(undefined, undefined, pictures),
      screenshotWait: 5_000,
      viewHold: 300,
      originals: store,
      fonts: new FontSource(fontShelf(shelfFolder)),
      send: async (mail) => void mails.push(mail),
    })
    base = api.base
    close = async () => {
      await api.close()
      await listen.close()
      await session.end()
      await pool.end()
    }
  })

  afterAll(async () => {
    await close()
  })

  async function connected(cookie: string): Promise<Client> {
    const client = new Client({ name: "airdesign-test", version: "0.0.0" })
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { cookie } } }),
    )
    return client
  }

  async function started() {
    const cookie = await signInByCode(base, mails, `view${randomBytes(4).toString("hex")}@example.com`)
    const agent = await connected(cookie)
    const app = await connected(cookie)
    const made = await agent.callTool({
      name: "airdesign_execute",
      arguments: { script: 'createDeck({ name: "Seen" })' },
    })
    const { deck } = made.structuredContent as { deck: string }
    return { agent, app, deck, cookie }
  }

  it("serves the view's shell from the API's public origin", async () => {
    const { agent, app } = await started()
    try {
      const { contents } = await app.readResource({ uri: "ui://airdesign/deck-v2.html" })
      expect((contents[0] as { text: string }).text).toContain('data-origin="https://app.example"')
      const { tools } = await agent.listTools()
      const shown = tools.filter(
        (tool) => (tool._meta?.ui as { visibility?: unknown } | undefined)?.visibility === undefined,
      )
      expect(shown.filter((tool) => tool._meta?.ui !== undefined).map((tool) => tool.name)).toEqual([
        "airdesign_stop_run",
      ])
      const stop = tools.find((tool) => tool.name === "airdesign_stop_run")
      expect(stop?._meta?.ui).toEqual({ resourceUri: "ui://airdesign/deck-v2.html" })
    } finally {
      await agent.close()
      await app.close()
    }
  })

  it("paints for an agent while the view waits for edits, then answers a quiet wait after its hold", async () => {
    const { agent, app, deck } = await started()
    pictures.paused = true
    try {
      const opened = (await app.callTool({ name: viewTools.open, arguments: { deck } })).structuredContent as Opened
      expect(opened).toMatchObject({ ok: true, deck })
      const fold = doom.readFold(opened.fold)!
      const [slide] = doom.slidesOf(fold).map((each) => each.id)
      const key = createHash("sha256").update(doom.slideKeyText(fold, slide!)).digest("hex")
      const quiet = await app.callTool({ name: viewTools.since, arguments: { deck, rev: opened.rev, wait: true } })
      expect(quiet.structuredContent).toEqual(
        stampFormat({ ok: true, deck, rev: opened.rev, role: "owner", edits: [] }),
      )

      const held = app.callTool({ name: viewTools.since, arguments: { deck, rev: opened.rev, wait: true } })
      const asked = agent.callTool({
        name: "airdesign_execute",
        arguments: { deck, script: `screenshot({ target: ${JSON.stringify(slide)} })` },
      })
      expect((await held).structuredContent).toMatchObject({ ok: true, deck, screenshots: true })
      const kept = await app.callTool({
        name: viewTools.screenshots,
        arguments: {
          deck,
          rev: opened.rev,
          screenshots: { keys: [{ slide, key }], images: [{ slide, key, type: "image/jpeg", data: shot }] },
        },
      })
      expect(kept.structuredContent).toEqual(stampFormat({ ok: true, deck, missing: [] }))
      const answer = await asked
      expect((answer.content as readonly Block[]).filter((block) => block.type === "image")).toEqual([
        { type: "image", data: shot, mimeType: "image/jpeg" },
      ])
      expect(answer.structuredContent).toMatchObject({ ok: true, screenshots: [slide] })
    } finally {
      pictures.paused = false
      await agent.close()
      await app.close()
    }
  })

  it("answers a screenshot of a deck no view shows without waiting for one to open, though the chat showed another deck", async () => {
    const { agent, app, deck } = await started()
    try {
      await app.callTool({ name: viewTools.open, arguments: { deck } })
      const made = await agent.callTool({
        name: "airdesign_execute",
        arguments: { script: 'createDeck({ name: "Unseen" })' },
      })
      const { deck: unseen } = made.structuredContent as { deck: string }
      const opened = (await agent.callTool({ name: viewTools.open, arguments: { deck: unseen } }))
        .structuredContent as Opened
      const [slide] = doom.slidesOf(doom.readFold(opened.fold)!).map((each) => each.id)
      const answer = await agent.callTool({
        name: "airdesign_execute",
        arguments: { deck: unseen, script: `screenshot({ target: ${JSON.stringify(slide)} })` },
      })
      expect(answer.structuredContent).toMatchObject({ ok: true, deck: unseen, screenshots: [slide] })
      expect((answer.content as readonly Block[]).filter((block) => block.type === "image")).toHaveLength(1)
    } finally {
      await agent.close()
      await app.close()
    }
  })

  it("answers the view only for the decks its account owns", async () => {
    const { agent, deck } = await started()
    const stranger = await connected(
      await signInByCode(base, mails, `other${randomBytes(4).toString("hex")}@example.com`),
    )
    try {
      const opened = await stranger.callTool({ name: viewTools.open, arguments: { deck } })
      expect(opened.structuredContent).toMatchObject({ ok: false })
      const followed = await stranger.callTool({ name: viewTools.since, arguments: { deck, rev: 1, wait: true } })
      expect(followed.structuredContent).toMatchObject({ ok: false })
    } finally {
      await agent.close()
      await stranger.close()
    }
  })

  it("hands the view the bytes of an image its account's deck holds, and nothing to another account", async () => {
    const { agent, app, deck, cookie } = await started()
    const stranger = await connected(
      await signInByCode(base, mails, `other${randomBytes(4).toString("hex")}@example.com`),
    )
    try {
      const asked = { deck, sha256: imageHash }
      expect((await app.callTool({ name: viewTools.media, arguments: asked })).structuredContent).toEqual(
        stampFormat({ ok: false, refusal: "missing" }),
      )
      const placed = await ask(base, "POST", "/decks/media/upload", { ...asked, bytes: image.length }, cookie)
      const signed = placed.json as OriginalUpload
      store.put(signed.url, image, signed.headers)
      expect((await app.callTool({ name: viewTools.media, arguments: asked })).structuredContent).toEqual({
        format: stampedFormat,
        ok: true,
        deck,
        sha256: imageHash,
        data: image.toString("base64"),
      })
      expect((await stranger.callTool({ name: viewTools.media, arguments: asked })).structuredContent).toEqual(
        stampFormat({ ok: false, refusal: "owner" }),
      )
    } finally {
      await agent.close()
      await app.close()
      await stranger.close()
    }
  })
})
