import { shareRoutes, stampFormat, stampedFormat } from "@airdesign/catalog"
import { createHash, randomBytes } from "node:crypto"

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import * as doom from "@airdesign/doom"
import sharp from "sharp"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { fontShelf, shelfFolder } from "../../../tooling/pdf/font-shelf.mjs"
import { FontSource } from "./platform/font-source.js"
import { DeckScreenshots } from "./doom/deck-screenshots.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { PausedPictures } from "./testing/paused-pictures.js"
import { DeckListen, openPool, type Mail, type Sql } from "./index.js"

const origins = { publicOrigin: "https://app.example", siteOrigin: "https://site.example" }
const shot = Buffer.from("not really a jpeg").toString("base64")

type Block = { readonly type: string; readonly text?: string; readonly data?: string }
type Answer = { readonly deck: string; readonly rev: number; readonly slides: readonly string[] }
type Pictured = { readonly ok: boolean; readonly refusal?: string; readonly missing?: readonly string[] }

describe("an open tab sends the screenshot of each slide of a Doom deck, and an agent reads it", () => {
  const mails: Mail[] = []
  const pictures = new PausedPictures()
  let base = ""
  let pool: Sql = openPool("postgres://deck@127.0.0.1/api")
  let close = async () => {}

  beforeAll(async () => {
    const info = await postgresInfo()
    const session = openPool(info.session, "doom-screenshots-session")
    pool = openPool(info.deck, "doom-screenshots-deck")
    const listen = new DeckListen(info.listen)
    const api = await serve({
      ...origins,
      session,
      deck: pool,
      listen,
      screenshots: new DeckScreenshots(undefined, undefined, pictures),
      screenshotWait: 150,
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

  beforeEach(() => {
    pictures.paused = false
  })

  afterAll(async () => {
    await close()
  })

  async function opened() {
    const cookie = await signInByCode(base, mails, `screenshots${randomBytes(4).toString("hex")}@example.com`)
    const transport = new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
      requestInit: { headers: { cookie } },
    })
    const client = new Client({ name: "airdesign-test", version: "0.0.0" })
    await client.connect(transport)
    const created = await client.callTool({
      name: "airdesign_execute",
      arguments: { script: 'createDeck({ name: "Seen" })' },
    })
    return { cookie, client, made: created.structuredContent as Answer }
  }

  async function keysOf(deck: string, cookie: string) {
    const answer = await ask(base, "POST", "/doom/open", { deck }, cookie)
    const fold = doom.readFold((answer.json as { fold: unknown }).fold)!
    const keyOf = (slide: string) =>
      createHash("sha256")
        .update(doom.slideKeyText(fold, slide as doom.NodeId))
        .digest("hex")
    return { rev: fold.rev, keyOf, slides: doom.slidesOf(fold).map((slide) => slide.id) }
  }

  const send = (deck: string, rev: number, screenshots: unknown, cookie: string) =>
    ask(base, "POST", "/doom/screenshots", { deck, rev, screenshots }, cookie)

  const read = (client: Client, deck: string, { slide }: { readonly slide: string | undefined }) =>
    client.callTool({
      name: "airdesign_execute",
      arguments: { deck, script: `screenshot({ target: ${JSON.stringify(slide)} })` },
    })

  const followed = (deck: string, rev: number, cookie: string) => send(deck, rev, { keys: [], images: [] }, cookie)

  it("asks the tab for no screenshot until an agent reads, then names the slides the agent asked for and gives it the current one", async () => {
    pictures.paused = true
    const { cookie, client, made } = await opened()
    try {
      const { rev, keyOf, slides } = await keysOf(made.deck, cookie)
      const keys = slides.map((slide) => ({ slide, key: keyOf(slide) }))
      const first = await send(made.deck, rev, { keys, images: [] }, cookie)
      expect(first.json).toEqual(stampFormat({ ok: true, deck: made.deck, missing: [] }))
      const [slide] = slides
      const pending = read(client, made.deck, { slide })
      await expect
        .poll(async () => (await send(made.deck, rev, { keys, images: [] }, cookie)).json)
        .toEqual(stampFormat({ ok: true, deck: made.deck, missing: [slide] }))
      const next = await send(
        made.deck,
        rev,
        { keys, images: [{ slide, key: keyOf(slide!), type: "image/jpeg", data: shot }] },
        cookie,
      )
      expect(next.json).toEqual(stampFormat({ ok: true, deck: made.deck, missing: [] }))
      const answer = await pending
      expect(answer.isError).not.toBe(true)
      const blocks = answer.content as readonly Block[]
      expect(blocks.filter((block) => block.type === "image")).toEqual([
        { type: "image", data: shot, mimeType: "image/jpeg" },
      ])
    } finally {
      await client.close()
    }
  })

  it("reports a font failure for the current slide and accepts a later capture of the same revision", async () => {
    pictures.paused = true
    const { cookie, client, made } = await opened()
    try {
      const { rev, keyOf, slides } = await keysOf(made.deck, cookie)
      const [slide] = slides
      const key = keyOf(slide!)
      const keys = [{ slide, key }]
      await followed(made.deck, rev, cookie)
      const pending = read(client, made.deck, { slide })
      await expect
        .poll(async () => (await send(made.deck, rev, { keys, images: [] }, cookie)).json)
        .toMatchObject({ missing: [slide] })
      const failed = await send(made.deck, rev, { keys, images: [], fontFailures: keys }, cookie)
      const answer = await pending
      expect(failed.json).toMatchObject({ ok: true })
      expect((answer.structuredContent as { note: string }).note).toContain(`A font could not load for ${slide!}`)
      expect((answer.content as readonly Block[]).some((block) => block.type === "image")).toBe(false)

      await followed(made.deck, rev, cookie)
      const retry = read(client, made.deck, { slide })
      await send(made.deck, rev, { keys, images: [{ slide, key, type: "image/jpeg", data: shot }] }, cookie)
      expect((await retry).structuredContent).toMatchObject({ screenshots: [slide] })
    } finally {
      await client.close()
    }
  })

  it("tells a tab that is following the deck, in its held catch-up, that an agent asked for screenshots", async () => {
    pictures.paused = true
    const { cookie, client, made } = await opened()
    try {
      const { rev, slides } = await keysOf(made.deck, cookie)
      const following = ask(base, "POST", "/doom/since", { deck: made.deck, rev, wait: true }, cookie)
      await new Promise((resolve) => setTimeout(resolve, 60))
      const reading = read(client, made.deck, { slide: slides[0] })
      expect((await following).json).toEqual({
        format: stampedFormat,
        ok: true,
        deck: made.deck,
        rev,
        role: "owner",
        edits: [],
        screenshots: true,
      })
      await reading
    } finally {
      await client.close()
    }
  })

  it("tells a tab that was between two catch-ups when an agent asked, in its next catch-up, once", async () => {
    pictures.paused = true
    const { cookie, client, made } = await opened()
    try {
      const { rev, slides } = await keysOf(made.deck, cookie)
      await followed(made.deck, rev, cookie)
      const reading = read(client, made.deck, { slide: slides[0] })
      await new Promise((resolve) => setTimeout(resolve, 40))
      const next = ask(base, "POST", "/doom/since", { deck: made.deck, rev, wait: true }, cookie)
      expect((await next).json).toEqual(
        stampFormat({ ok: true, deck: made.deck, rev, role: "owner", edits: [], screenshots: true }),
      )
      const told = ask(base, "POST", "/doom/since", { deck: made.deck, rev, screenshots: true }, cookie)
      expect((await told).json).toEqual(stampFormat({ ok: true, deck: made.deck, rev, role: "owner", edits: [] }))
      await reading
    } finally {
      await client.close()
    }
  })

  it("paints the slide on the server when the open tab holds only an older picture of it", async () => {
    const { cookie, client, made } = await opened()
    try {
      const { rev, slides } = await keysOf(made.deck, cookie)
      const [slide] = slides
      const stale = {
        keys: [{ slide, key: "f".repeat(64) }],
        images: [{ slide, key: "f".repeat(64), type: "image/jpeg", data: shot }],
      }
      expect((await send(made.deck, rev, stale, cookie)).json).toMatchObject({ ok: true })
      const answer = await read(client, made.deck, { slide })
      expect(answer.structuredContent).toMatchObject({ ok: true, screenshots: [slide] })
      expect((answer.structuredContent as { note: string }).note).not.toContain("No screenshot")
      const images = (answer.content as readonly Block[]).filter((block) => block.type === "image")
      expect(images).toHaveLength(1)
      expect(images[0]!.data).not.toBe(shot)
      const picture = await sharp(Buffer.from(images[0]!.data!, "base64")).metadata()
      expect([picture.format, picture.width, picture.height]).toEqual(["jpeg", 1280, 720])
    } finally {
      await client.close()
    }
  })

  it("picks up a screenshot that lands while the agent waits", async () => {
    pictures.paused = true
    const { cookie, client, made } = await opened()
    try {
      const { rev, keyOf, slides } = await keysOf(made.deck, cookie)
      const [slide] = slides
      await followed(made.deck, rev, cookie)
      const pending = read(client, made.deck, { slide })
      await new Promise((resolve) => setTimeout(resolve, 40))
      const keys = [{ slide, key: keyOf(slide!) }]
      await send(
        made.deck,
        rev,
        { keys, images: [{ slide, key: keyOf(slide!), type: "image/jpeg", data: shot }] },
        cookie,
      )
      const blocks = (await pending).content as readonly Block[]
      expect(blocks.filter((block) => block.type === "image")).toHaveLength(1)
    } finally {
      await client.close()
    }
  })

  it("paints the slide on the server when no tab follows the deck, at the tab's size, and asks no tab for a screenshot", async () => {
    const { cookie, client, made } = await opened()
    try {
      const { rev, slides } = await keysOf(made.deck, cookie)
      const answer = await read(client, made.deck, { slide: slides[0] })
      expect(answer.structuredContent).toMatchObject({ ok: true, screenshots: [slides[0]] })
      expect(answer.structuredContent).not.toHaveProperty("screenshotStatus")
      const images = (answer.content as readonly Block[]).filter((block) => block.type === "image")
      expect(images).toHaveLength(1)
      const picture = await sharp(Buffer.from(images[0]!.data!, "base64")).metadata()
      expect([picture.format, picture.width, picture.height]).toEqual(["jpeg", 1280, 720])
      const told = await ask(base, "POST", "/doom/since", { deck: made.deck, rev }, cookie)
      expect(told.json).toEqual(stampFormat({ ok: true, deck: made.deck, rev, role: "owner", edits: [] }))
    } finally {
      await client.close()
    }
  })

  it("paints on the server and asks no tab when the tab that followed the deck has closed", async () => {
    const { cookie, client, made } = await opened()
    try {
      const { rev, slides } = await keysOf(made.deck, cookie)
      const openDeck = async () => {
        const state = await client.callTool({ name: "airdesign_get_app_state", arguments: {} })
        return (state.structuredContent as { openDeck: { deck: string } | null }).openDeck?.deck ?? null
      }
      const closed = new AbortController()
      const following = fetch(`${base}/doom/since`, {
        method: "POST",
        signal: closed.signal,
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ deck: made.deck, rev, wait: true }),
      }).catch(() => undefined)
      await expect.poll(openDeck, { timeout: 4_000 }).toBe(made.deck)
      closed.abort()
      await following
      await expect.poll(openDeck, { timeout: 4_000 }).toBeNull()
      const answer = await read(client, made.deck, { slide: slides[0] })
      expect(answer.structuredContent).toMatchObject({ ok: true, screenshots: [slides[0]] })
      const told = await ask(base, "POST", "/doom/since", { deck: made.deck, rev }, cookie)
      expect(told.json).toEqual(stampFormat({ ok: true, deck: made.deck, rev, role: "owner", edits: [] }))
    } finally {
      await client.close()
    }
  })

  it("paints at the width the agent asks, up to the slide's own, without asking the open tab", async () => {
    const { cookie, client, made } = await opened()
    try {
      const { rev, keyOf, slides } = await keysOf(made.deck, cookie)
      const [slide] = slides
      await send(made.deck, rev, { keys: [{ slide, key: keyOf(slide!) }], images: [] }, cookie)
      const sized = async (width: number) => {
        const answer = await client.callTool({
          name: "airdesign_execute",
          arguments: {
            deck: made.deck,
            script: `screenshot({ target: ${JSON.stringify(slide)}, width: ${String(width)} })`,
          },
        })
        const [picture] = (answer.content as readonly Block[]).filter((block) => block.type === "image")
        const { width: w, height: h } = await sharp(Buffer.from(picture!.data!, "base64")).metadata()
        return [w, h]
      }
      expect(await sized(1920)).toEqual([1920, 1080])
      expect(await sized(640)).toEqual([640, 360])
      const told = await ask(base, "POST", "/doom/since", { deck: made.deck, rev }, cookie)
      expect(told.json).toEqual(stampFormat({ ok: true, deck: made.deck, rev, role: "owner", edits: [] }))
      const wide = await client.callTool({
        name: "airdesign_execute",
        arguments: { deck: made.deck, script: `screenshot({ target: ${JSON.stringify(slide)}, width: 4000 })` },
      })
      expect((wide.structuredContent as { note: string }).note).toContain("from 320 to 1920")
    } finally {
      await client.close()
    }
  })

  it("paints every slide on the server when no tab follows the deck, and lays the whole deck on one numbered sheet", async () => {
    const { client, made } = await opened()
    try {
      const added = await client.callTool({
        name: "airdesign_execute",
        arguments: {
          deck: made.deck,
          script: `Array.from({ length: 7 }, (_, at) => {
            const slide = insert({ kind: "slide" })
            insert({ kind: "text", parent: slide, text: "Point " + at })
            return slide
          })`,
        },
      })
      const slides = [made.slides[0], ...(added.structuredContent as { result: string[] }).result]
      const answer = await client.callTool({
        name: "airdesign_execute",
        arguments: { deck: made.deck, script: "screenshot()" },
      })
      expect(answer.structuredContent).toMatchObject({ ok: true, sheets: [slides] })
      expect(String((answer.structuredContent as { note: string }).note)).not.toContain("blank on the sheet")
      const images = (answer.content as readonly Block[]).filter((block) => block.type === "image")
      expect(images).toHaveLength(1)
      const picture = await sharp(Buffer.from(images[0]!.data!, "base64")).metadata()
      expect([picture.format, picture.width, picture.height]).toEqual([
        "jpeg",
        24 + 5 * (400 + 24),
        24 + 2 * (36 + 225 + 24),
      ])
    } finally {
      await client.close()
    }
  })

  it("never shows an agent a screenshot another account's tab sent, and paints it on the server instead", async () => {
    const { cookie, client, made } = await opened()
    try {
      const email = `screenshots${randomBytes(4).toString("hex")}@example.com`
      const other = await signInByCode(base, mails, email)
      const shared = await ask(
        base,
        "POST",
        shareRoutes.share.path,
        { deck: made.deck, email, role: "can-edit" },
        cookie,
      )
      expect(shared.json).toMatchObject({ ok: true })
      const { rev, keyOf, slides } = await keysOf(made.deck, cookie)
      const [slide] = slides
      const keys = [{ slide, key: keyOf(slide!) }]
      const planted = { keys, images: [{ slide, key: keyOf(slide!), type: "image/jpeg", data: shot }] }
      expect((await send(made.deck, rev, planted, other)).json).toMatchObject({ ok: true })
      const answer = await read(client, made.deck, { slide })
      const images = (answer.content as readonly Block[]).filter((block) => block.type === "image")
      expect(images).toHaveLength(1)
      expect(images[0]!.data).not.toBe(shot)
      expect((await sharp(Buffer.from(images[0]!.data!, "base64")).metadata()).format).toBe("jpeg")
      const told = await ask(base, "POST", "/doom/since", { deck: made.deck, rev }, other)
      expect(told.json).not.toHaveProperty("screenshots")
    } finally {
      await client.close()
    }
  })

  it("refuses another account's deck, a revision the deck has not reached, and a slide id that is no id", async () => {
    const { cookie, client, made } = await opened()
    try {
      const other = await signInByCode(base, mails, `screenshots${randomBytes(4).toString("hex")}@example.com`)
      const { rev, slides } = await keysOf(made.deck, cookie)
      const keys = [{ slide: slides[0], key: "a".repeat(64) }]
      expect(((await send(made.deck, rev, { keys, images: [] }, other)).json as Pictured).refusal).toBe("owner")
      expect(((await send(made.deck, rev + 5, { keys, images: [] }, cookie)).json as Pictured).refusal).toBe("stale")
      const bad = { keys: [{ slide: "no id", key: "a".repeat(64) }], images: [] }
      expect(((await send(made.deck, rev, bad, cookie)).json as Pictured).refusal).toBe("field")
    } finally {
      await client.close()
    }
  })
})
