import { randomBytes } from "node:crypto"
import { type DeckId, deckRoutes, doomRoutes, formatHeaders, shareRoutes, templateRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { seededDraw } from "@airdesign/doom/testing"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { createDoom } from "./doom/doom-deck.js"
import { startIds } from "./doom/doom-start.js"
import { ask } from "./testing/harness.js"
import { type Answer, type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person
let friend: Person
let agent: Client

beforeAll(async () => {
  stack = await sharingStack({ draw: seededDraw(7) })
  owner = await stack.person("owner")
  friend = await stack.person("friend")
  agent = new Client({ name: "airdesign-test", version: "0.0.0" })
  await agent.connect(
    new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
      requestInit: { headers: { cookie: owner.cookie } },
    }),
  )
})

afterAll(async () => {
  await agent.close()
  await stack.close()
})

async function fileOf(product?: doom.Product): Promise<string> {
  const deck = `product${randomBytes(6).toString("hex")}`
  const created = await stack.post(
    doomRoutes.create.path,
    { deck, ...(product === undefined ? {} : { product }) },
    owner,
  )
  expect(created).toMatchObject({ ok: true })
  return deck
}

const call = async (name: string, args: Record<string, unknown>) =>
  (await agent.callTool({ name, arguments: args })).structuredContent as Answer

async function openedProduct(deck: string, who = owner) {
  const fold = doom.readFold((await stack.post(doomRoutes.open.path, { deck }, who)).fold)
  return fold === undefined ? undefined : doom.deckProduct(fold)
}

async function listFor(who: Person, path: string, headers: Readonly<Record<string, string>> = formatHeaders) {
  const { json } = await ask(stack.base, "POST", path, {}, who.cookie, headers)
  return json as {
    readonly ok: boolean
    readonly decks: { deck: string; product: string }[]
    readonly trash?: unknown[]
  }
}

async function film(): Promise<string> {
  const deck = `film${randomBytes(6).toString("hex")}`
  expect(await createDoom(stack.admin, { deck: deck as DeckId }, owner.email, { product: "motion" })).toMatchObject({
    ok: true,
  })
  return deck
}

async function answers(deck: string) {
  const { decks } = await listFor(owner, deckRoutes.list.path)
  const state = await call("airdesign_get_app_state", {})
  const read = await call("airdesign_execute", { deck, script: "get()" })
  const listed = (rows: unknown) => (rows as { deck: string; product: string }[]).find((row) => row.deck === deck)
  return {
    opened: await openedProduct(deck),
    list: listed(decks)?.product,
    state: listed(state.decks)?.product,
    get: (read.result as { product?: string } | undefined)?.product,
  }
}

const everywhere = (product: doom.Product) => ({ opened: product, list: product, state: product, get: product })

describe("a file's product on the server", () => {
  it("answers deck everywhere for a deck, whose stored document holds no word", async () => {
    const deck = await fileOf()
    expect(await answers(deck)).toEqual(everywhere("deck"))
    const { rows } = await stack.admin.query<{ held: boolean }>(
      "select node ? 'product' as held from deck.doom_node where deck = $1 and type = 'deck'",
      [deck],
    )
    expect(rows).toEqual([{ held: false }])
  })

  it("answers page everywhere for a file made as a page, for its people too", async () => {
    const deck = await fileOf("page")
    expect(await answers(deck)).toEqual(everywhere("page"))
    await stack.post(shareRoutes.share.path, { deck, email: friend.email, role: "can-view" }, owner)
    expect(await openedProduct(deck, friend)).toBe("page")
    const shared = await stack.post(shareRoutes.shared.path, {}, friend)
    expect(shared.decks).toMatchObject([{ deck, product: "page" }])
  })

  it("answers motion everywhere for a film, which opens as one blank shot, takes an edit and has no export or Present", async () => {
    const deck = await film()
    expect(await answers(deck)).toEqual(everywhere("motion"))
    const fold = doom.readFold((await stack.post(doomRoutes.open.path, { deck }, owner)).fold)!
    expect(doom.deckOf(fold).size).toEqual({ w: 1920, h: 1080, product: "motion" })
    expect(doom.slidesOf(fold).map(({ name }) => name)).toEqual(["Shot 1"])
    expect(await stack.edit(owner, deck, [{ node: startIds.slide, prop: "name", value: "Opening" }])).toMatchObject({
      ok: true,
    })
    const noted = (script: string) => call("airdesign_execute", { deck, script })
    expect(await noted('exportDeck({ format: "pdf" })')).toMatchObject({
      ok: false,
      note: expect.stringContaining("A film has no export yet."),
    })
    expect(await noted("presentLink({ on: true })")).toMatchObject({
      ok: false,
      note: expect.stringContaining("A film has no Present"),
    })
  })

  it("lets neither a person nor an agent make a film yet", async () => {
    const deck = `film${randomBytes(6).toString("hex")}`
    expect(await stack.post(doomRoutes.create.path, { deck, product: "motion" }, owner)).toMatchObject({ ok: false })
    expect(await call("airdesign_execute", { script: 'createDeck({ product: "motion" })' })).toMatchObject({
      ok: false,
      field: "product",
    })
  })

  it("lets a person make a film on a server that opens films", async () => {
    const open = await sharingStack({ films: true })
    try {
      const person = await open.person("director")
      const deck = `film${randomBytes(6).toString("hex")}`
      expect(await open.post(doomRoutes.create.path, { deck, product: "motion" }, person)).toMatchObject({ ok: true })
    } finally {
      await open.close()
    }
  })

  it("leaves a film out of the lists of a tab whose code cannot read one, and keeps the rest", async () => {
    const page = await fileOf("page")
    const [kept, trashed] = [await film(), await film()]
    await stack.post(deckRoutes.trash.path, { deck: trashed }, owner)
    for (const deck of [page, kept])
      await stack.post(shareRoutes.share.path, { deck, email: friend.email, role: "can-view" }, owner)
    const ids = (rows: unknown) => (rows as { deck: string }[]).map(({ deck }) => deck)
    const home = await listFor(owner, deckRoutes.list.path)
    expect(ids(home.decks)).toEqual(expect.arrayContaining([page, kept]))
    expect(ids(home.trash)).toContain(trashed)
    expect(ids((await listFor(friend, shareRoutes.shared.path)).decks)).toEqual(expect.arrayContaining([page, kept]))
    for (const headers of [{}, { "x-airdesign-format": "9" }]) {
      const older = await listFor(owner, deckRoutes.list.path, headers)
      const products = [...older.decks, ...(older.trash as typeof older.decks)].map(({ product }) => product)
      expect(ids(older.decks)).toContain(page)
      expect(products).not.toContain("motion")
      const shared = ids((await listFor(friend, shareRoutes.shared.path, headers)).decks)
      expect(shared).toContain(page)
      expect(shared).not.toContain(kept)
    }
  })

  it("invites a person to a page or a deck by its own word", async () => {
    const invited = async (product: doom.Product) => {
      const email = stack.emailOf("invited")
      await stack.post(shareRoutes.share.path, { deck: await fileOf(product), email, role: "can-view" }, owner)
      const [mail] = stack.mailsTo(email)
      const button = />(Open [^<]+)<\/a>/.exec(mail?.html ?? "")?.[1]
      return { body: mail?.text.split("\n")[2], button }
    }
    expect({ deck: await invited("deck"), page: await invited("page") }).toEqual({
      deck: {
        body: "Open the deck in AirDesign. Sign in with this email address to get access.",
        button: "Open deck",
      },
      page: {
        body: "Open the page in AirDesign. Sign in with this email address to get access.",
        button: "Open page",
      },
    })
  })

  it("refuses to change a file's product, with a reason, and leaves it as it was", async () => {
    for (const [product, next] of [
      ["page", "deck"],
      ["deck", "page"],
    ] as const) {
      const deck = await fileOf(product)
      expect(await stack.edit(owner, deck, [{ node: startIds.deck, prop: "product", value: next }])).toMatchObject({
        ok: false,
        refusal: "edit",
        refused: "shape",
        prop: "product",
        field: "product",
        expect: { code: "product-fixed" },
      })
      const asked = await call("airdesign_execute", { deck, script: `variables({ product: "${next}" })` })
      expect(asked).toMatchObject({
        ok: false,
        refusal: "field",
        note: "Nothing landed. Operation 1 (variables) at line 1: variables takes no product. Its fields: style, variant, colors, fonts, values, name, nameFollows, language, size.",
      })
      expect(await answers(deck)).toEqual(everywhere(product))
    }
  })

  it("keeps a page a page through a template, before and after it is published, and through a file made from it", async () => {
    const deck = await fileOf("page")
    const made = await stack.post(templateRoutes.make.path, { deck, keepImages: false }, owner)
    expect(made).toMatchObject({ ok: true, template: { product: "page", publishedRev: null } })
    const { template, deck: draft } = made.template as unknown as { template: string; deck: string }
    expect(await answers(draft)).toEqual(everywhere("page"))
    expect(await stack.post(templateRoutes.publish.path, { template }, owner)).toMatchObject({
      template: { product: "page" },
    })
    const read = await call("airdesign_execute", { script: `template({ id: "${template}" })` })
    expect(read.result).toMatchObject({ product: "page" })
    const used = await stack.post(templateRoutes.use.path, { template }, owner)
    expect(await answers(used.deck as unknown as string)).toEqual(everywhere("page"))
  })

  it("finds one product's templates for an agent and opens the file its template makes", async () => {
    const publishedFrom = async (product: doom.Product, name: string) => {
      const made = await stack.post(templateRoutes.make.path, { deck: await fileOf(product), keepImages: false }, owner)
      const { template } = made.template as unknown as { template: string }
      expect(await stack.post(templateRoutes.publish.path, { template, name }, owner)).toMatchObject({ ok: true })
      return template
    }
    const page = await publishedFrom("page", "Harbour poster")
    const deck = await publishedFrom("deck", "Harbour review")
    const later = await publishedFrom("page", "Harbour notice")
    const asked = async (ask: string) => {
      const { result } = await call("airdesign_execute", { script: `templates(${ask})` })
      return (result as unknown as { id: string; product: string }[]).map(({ id, product }) => ({ id, product }))
    }
    const pages = [
      { id: later, product: "page" },
      { id: page, product: "page" },
    ]
    expect(await asked('{ query: "harbour", product: "page" }')).toEqual(pages)
    expect(await asked('{ query: "harbour", product: "page", scope: "mine", limit: 1 }')).toEqual(pages.slice(0, 1))
    expect(await asked('{ query: "harbour", product: "page", scope: "community" }')).toEqual([])
    expect(await asked('{ query: "harbour", product: "deck" }')).toEqual([{ id: deck, product: "deck" }])
    expect(await asked('{ query: "harbour" }')).toHaveLength(3)
    expect(await call("airdesign_execute", { script: 'templates({ product: "site" })' })).toMatchObject({
      ok: false,
      field: "product",
      note: expect.stringContaining("deck, page"),
    })
    const opened = await call("airdesign_execute", { script: `createDeck({ template: "${page}" })` })
    expect(opened).toMatchObject({ ok: true, template: page })
    expect(await answers(opened.deck as unknown as string)).toEqual(everywhere("page"))
  })

  it("answers deck for a deck's template", async () => {
    const made = await stack.post(templateRoutes.make.path, { deck: await fileOf(), keepImages: false }, owner)
    expect(made.template).toMatchObject({ product: "deck" })
  })

  it("keeps the product when an agent's run is undone", async () => {
    const deck = await fileOf("page")
    const ran = await call("airdesign_execute", { deck, script: `variables({ name: "Fair poster" })` })
    expect(ran).toMatchObject({ ok: true, runId: expect.any(String) })
    expect(await call("airdesign_undo_run", { deck, runId: ran.runId })).toMatchObject({ ok: true })
    expect(await answers(deck)).toEqual(everywhere("page"))
  })
})
