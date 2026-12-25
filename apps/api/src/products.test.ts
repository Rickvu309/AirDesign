import { randomBytes } from "node:crypto"
import { deckRoutes, doomRoutes, shareRoutes, templateRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { seededDraw } from "@airdesign/doom/testing"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { startIds } from "./doom/doom-start.js"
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

async function answers(deck: string) {
  const { decks } = await stack.post(deckRoutes.list.path, {}, owner)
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
