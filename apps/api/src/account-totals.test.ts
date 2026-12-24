import { randomBytes } from "node:crypto"

import { accountRoutes, deckRoutes, doomRoutes, shareRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { startIds } from "./doom/doom-start.js"
import { LocalOriginalStore } from "./platform/local-original-store.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { freshChat } from "./testing/reach-stack.js"

const mails: Mail[] = []
let clock = Date.UTC(2026, 11, 10, 6)
const bases = { roomy: "", tight: "" }
let close = async () => {}
let decksDb: ReturnType<typeof openPool> | undefined

const person: doom.Author = { kind: "person", id: "tab-1" }
const at = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "account-totals-session")
  const deck = openPool(info.deck, "account-totals-deck")
  decksDb = deck
  const listen = new DeckListen(info.listen)
  const shared = {
    session,
    deck,
    listen,
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    originals: new LocalOriginalStore(),
    now: () => clock,
    send: async (mail: Mail) => void mails.push(mail),
  }
  const roomy = await serve(shared)
  const tight = await serve({ ...shared, accountLimits: { logoLookups: 120, decks: 3, stored: 60_000 } })
  bases.roomy = roomy.base
  bases.tight = tight.base
  close = async () => {
    await roomy.close()
    await tight.close()
    await listen.close()
    await Promise.all([session.end(), deck.end()])
  }
})

afterAll(async () => {
  await close()
})

async function signedIn(base: string) {
  const email = `totals${randomBytes(5).toString("hex")}@example.com`
  const cookie = await signInByCode(base, mails, email)
  const post = async (path: string, body: unknown) => (await ask(base, "POST", path, body, cookie)).json as any
  const create = (deck = `totals${randomBytes(6).toString("hex")}`) =>
    post(doomRoutes.create.path, { deck }).then((answer) => ({ deck, answer }))
  const writer = `p${randomBytes(4).toString("hex")}`
  let made = 0
  const write = (deck: string, once: string, words: string) => {
    made += 1
    const node = doom.nodeId(`${writer}:${String(made)}`)
    return post(doomRoutes.edit.path, {
      deck,
      edit: {
        once,
        author: person,
        writes: [
          { node, prop: "type", value: "shape" },
          { node, prop: "parent", value: at(startIds.slide) },
          { node, prop: "name", value: words },
        ],
      },
    })
  }
  const mcp = new McpClient({ name: "airdesign-test", version: "0.0.0" })
  await mcp.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { cookie } } }))
  const execute = async (script: string, deck?: string) =>
    (
      await mcp.callTool({
        name: "airdesign_execute",
        arguments: { script, ...(deck === undefined ? {} : { deck }) },
        _meta: freshChat(),
      })
    ).structuredContent as Record<string, unknown>
  return { email, post, create, write, execute }
}

describe("an account at its deck total", () => {
  it("is refused a new deck by the editor and by its agent, and keeps opening, editing and deleting its decks", async () => {
    const someone = await signedIn(bases.tight)
    const decks = [await someone.create(), await someone.create(), await someone.create()].map(({ deck }) => deck)
    expect((await someone.create()).answer).toMatchObject({ ok: false, refusal: "limit" })
    expect(await someone.execute("createDeck()")).toMatchObject({ ok: false, refusal: "full" })
    expect(await someone.execute(`createDeck({ from: "${decks[0]!}" })`)).toMatchObject({ ok: false, refusal: "full" })
    expect((await someone.post(doomRoutes.open.path, { deck: decks[0] })).ok).toBe(true)
    expect((await someone.write(decks[0]!, "kept", "Still editable")).ok).toBe(true)
    await someone.post(deckRoutes.trash.path, { deck: decks[0] })
    expect((await someone.create()).answer).toMatchObject({ ok: false, refusal: "limit" })
    await someone.post(deckRoutes.delete.path, { decks: [decks[0]] })
    expect((await someone.create()).answer.ok).toBe(true)
    clock += 61_000
  })
})

describe("an account at its stored total", () => {
  it("refuses edits and pictures past the total, says the account is full, and makes room when a deck is deleted", async () => {
    const someone = await signedIn(bases.tight)
    const { deck } = await someone.create()
    const words = "x".repeat(150)
    let landed = 0
    let last: any
    for (; landed < 1_000; landed += 1) {
      last = await someone.write(deck, `w${String(landed)}`, words)
      if (last.ok !== true) break
    }
    expect(landed).toBeGreaterThan(50)
    expect(last).toMatchObject({ ok: false, refusal: "edit", refused: "limit", field: "account" })
    expect((await someone.post(doomRoutes.open.path, { deck })).ok).toBe(true)
    expect(await someone.post(deckRoutes.mediaUpload.path, { deck, bytes: 10, sha256: "c".repeat(64) })).toMatchObject({
      ok: false,
      refusal: "limit",
    })
    expect((await someone.create()).answer).toMatchObject({ ok: false, refusal: "limit" })
    await someone.post(deckRoutes.trash.path, { deck })
    await someone.post(deckRoutes.delete.path, { decks: [deck] })
    const next = await someone.create()
    expect(next.answer.ok).toBe(true)
    expect((await someone.write(next.deck, "after", words)).ok).toBe(true)
    clock += 61_000
  }, 60_000)

  it("refuses an edit that names an agent's run past the total once the room kept for undoing runs is spent", async () => {
    const someone = await signedIn(bases.tight)
    const made = await someone.execute("createDeck()")
    const deck = String(made.deck)
    await someone.execute(
      'insert({ parent: get().slides[0], kind: "text", text: "Agent", box: { x: 0, y: 0, w: 400, h: 80 } })',
      deck,
    )
    const opened = await someone.post(doomRoutes.open.path, { deck, onces: [] })
    const [run] = Object.keys((opened.fold as { runs: Record<string, unknown> }).runs)
    expect(run).toBeDefined()
    const words = "x".repeat(150)
    let landed = 0
    let last: any
    for (; landed < 4_000; landed += 1) {
      const node = doom.nodeId(`r:${String(landed)}`)
      const answer: any = await someone.post(doomRoutes.edit.path, {
        deck,
        edit: {
          once: `r${String(landed)}`,
          author: person,
          runUndo: { run, undone: false },
          writes: [
            { node, prop: "type", value: "shape" },
            { node, prop: "parent", value: at(startIds.slide) },
            { node, prop: "name", value: words },
          ],
        },
      })
      last = answer
      if (answer.ok !== true) break
    }
    expect(landed).toBeLessThan(4_000)
    expect(last).toMatchObject({ ok: false, refusal: "edit", refused: "limit", field: "account" })
    clock += 61_000
  }, 600_000)

  it("keeps editing an account whose pictures stored before this change pass the total, and refuses it a new picture", async () => {
    const someone = await signedIn(bases.tight)
    const { deck } = await someone.create()
    await decksDb!.query("insert into deck.media (key, deck, sha256, bytes, account) values ($1, $2, $3, $4, $5)", [
      `before/${deck}`,
      deck,
      "d".repeat(64),
      90_000,
      someone.email,
    ])
    expect((await someone.write(deck, "after-pictures", "Still editable")).ok).toBe(true)
    expect(await someone.post(deckRoutes.mediaUpload.path, { deck, bytes: 10, sha256: "e".repeat(64) })).toMatchObject({
      ok: false,
      refusal: "limit",
    })
    clock += 61_000
  })

  it("leaves an account with no total untouched by the same edits", async () => {
    const someone = await signedIn(bases.roomy)
    const { deck } = await someone.create()
    for (let landed = 0; landed < 120; landed += 1)
      expect((await someone.write(deck, `w${String(landed)}`, "x".repeat(150))).ok).toBe(true)
    clock += 61_000
  }, 60_000)
})

describe("a deck shared with someone who edits it", () => {
  const fill = async (writer: Awaited<ReturnType<typeof signedIn>>, deck: string, tag: string) => {
    let last: any
    for (let landed = 0; landed < 1_000; landed += 1) {
      last = await writer.write(deck, `${tag}${String(landed)}`, "x".repeat(150))
      if (last.ok !== true) return { landed, last }
    }
    return { landed: 1_000, last }
  }

  it.each(["invited", "link"] as const)(
    "charges a collaborator's edits to the collaborator, so the owner keeps editing every deck (%s)",
    async (how) => {
      const owner = await signedIn(bases.tight)
      const editor = await signedIn(bases.tight)
      const { deck: shared } = await owner.create()
      const { deck: other } = await owner.create()
      const opened =
        how === "invited"
          ? await owner.post(shareRoutes.share.path, { deck: shared, email: editor.email, role: "can-edit" })
          : await owner.post(shareRoutes.link.path, { deck: shared, access: "everyone", role: "can-edit" })
      expect(opened.ok).toBe(true)
      const filled = await fill(editor, shared, "c")
      expect(filled.landed).toBeGreaterThan(50)
      expect(filled.last).toMatchObject({ ok: false, refusal: "edit", refused: "limit", field: "account" })
      expect((await owner.write(other, "owner-other", "The owner's own deck")).ok).toBe(true)
      expect((await owner.write(shared, "owner-shared", "The owner's shared deck")).ok).toBe(true)
      expect(
        await owner.post(deckRoutes.mediaUpload.path, { deck: other, bytes: 10, sha256: "f".repeat(64) }),
      ).toMatchObject({
        ok: true,
      })
      expect((await owner.create()).answer.ok).toBe(true)
      expect((await editor.create()).answer).toMatchObject({ ok: false, refusal: "limit" })
      clock += 61_000
    },
    120_000,
  )

  it("charges a collaborator's pictures on a shared deck to the collaborator", async () => {
    const owner = await signedIn(bases.tight)
    const editor = await signedIn(bases.tight)
    const { deck: shared } = await owner.create()
    const { deck: other } = await owner.create()
    expect((await owner.post(shareRoutes.share.path, { deck: shared, email: editor.email, role: "can-edit" })).ok).toBe(
      true,
    )
    expect(
      (await editor.post(deckRoutes.mediaUpload.path, { deck: shared, bytes: 50_000, sha256: "a".repeat(64) })).ok,
    ).toBe(true)
    expect(
      (await owner.post(deckRoutes.mediaUpload.path, { deck: other, bytes: 50_000, sha256: "b".repeat(64) })).ok,
    ).toBe(true)
    expect(
      await editor.post(deckRoutes.mediaUpload.path, { deck: shared, bytes: 20_000, sha256: "c".repeat(64) }),
    ).toMatchObject({
      ok: false,
      refusal: "limit",
    })
    clock += 61_000
  })

  it("leaves a collaborator's edits off the owner's total after the collaborator deletes their account", async () => {
    const owner = await signedIn(bases.tight)
    const editor = await signedIn(bases.tight)
    const { deck: shared } = await owner.create()
    expect((await owner.post(shareRoutes.share.path, { deck: shared, email: editor.email, role: "can-edit" })).ok).toBe(
      true,
    )
    expect((await fill(editor, shared, "g")).last).toMatchObject({ refused: "limit", field: "account" })
    expect((await editor.post(accountRoutes.delete.path, { email: editor.email })).ok).toBe(true)
    expect((await owner.write(shared, "owner-after", "Still the owner's room")).ok).toBe(true)
    clock += 61_000
  }, 120_000)

  it("refuses a new collaborator once a shared deck is as full as one account, and keeps its owner editing it", async () => {
    const owner = await signedIn(bases.tight)
    const first = await signedIn(bases.tight)
    const { deck: shared } = await owner.create()
    expect((await owner.post(shareRoutes.link.path, { deck: shared, access: "everyone", role: "can-edit" })).ok).toBe(
      true,
    )
    expect((await fill(first, shared, "h")).last).toMatchObject({ refused: "limit", field: "account" })
    expect((await first.post(accountRoutes.delete.path, { email: first.email })).ok).toBe(true)
    const next = await signedIn(bases.tight)
    expect(await next.write(shared, "next-1", "x".repeat(150))).toMatchObject({
      ok: false,
      refusal: "edit",
      refused: "limit",
      field: "deck",
    })
    expect(
      await next.execute(
        'insert({ parent: get().slides[0], kind: "text", text: "Agent", box: { x: 0, y: 0, w: 400, h: 80 } })',
        shared,
      ),
    ).toMatchObject({ ok: false, refusal: "limit" })
    expect((await owner.write(shared, "owner-full", "The owner's own deck")).ok).toBe(true)
    const { deck: own } = await next.create()
    expect((await next.write(own, "next-own", "A deck of their own")).ok).toBe(true)
    clock += 61_000
  }, 120_000)

  it("frees the collaborator's room when the owner deletes the deck for good", async () => {
    const owner = await signedIn(bases.tight)
    const editor = await signedIn(bases.tight)
    const { deck: shared } = await owner.create()
    expect((await owner.post(shareRoutes.share.path, { deck: shared, email: editor.email, role: "can-edit" })).ok).toBe(
      true,
    )
    expect((await fill(editor, shared, "d")).last).toMatchObject({ refused: "limit", field: "account" })
    await owner.post(deckRoutes.trash.path, { deck: shared })
    await owner.post(deckRoutes.delete.path, { decks: [shared] })
    const { deck: own, answer } = await editor.create()
    expect(answer.ok).toBe(true)
    expect((await editor.write(own, "editor-after", "Room again")).ok).toBe(true)
    clock += 61_000
  }, 120_000)
})
