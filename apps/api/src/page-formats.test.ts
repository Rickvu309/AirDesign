import { randomBytes } from "node:crypto"
import { accountRoutes, doomRoutes, productDefaults } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { seededDraw } from "@airdesign/doom/testing"
import { productFormats } from "@airdesign/taste"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { type Answer, type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person
let agent: Client

beforeAll(async () => {
  stack = await sharingStack({ draw: seededDraw(11) })
  owner = await stack.person("owner")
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

const create = async (asked: { readonly product?: doom.Product; readonly format?: string }) => {
  const deck = `format${randomBytes(6).toString("hex")}`
  return { deck, answer: await stack.post(doomRoutes.create.path, { deck, ...asked }, owner) }
}

async function opened(deck: string): Promise<doom.Doom> {
  const fold = doom.readFold((await stack.post(doomRoutes.open.path, { deck }, owner)).fold)
  if (fold === undefined) throw new Error("no file")
  return fold
}

const execute = async (deck: string, script: string) =>
  (await agent.callTool({ name: "airdesign_execute", arguments: { deck, script } })).structuredContent as Answer

const layoutNames = [
  "layout.slide.w",
  "layout.slide.h",
  "layout.margin.side",
  "layout.region.body.y",
  "layout.region.body.w",
  "layout.region.body.h",
]
const layoutScript = (look = "") =>
  `const v = variables({ ${look} }); Object.fromEntries(${JSON.stringify(layoutNames)}.map((name) => [name, v[name]]))`

const blankPages = (file: doom.Doom) => doom.slidesOf(file).map(({ id }) => doom.childrenOf(file, id).length)

describe("a page file made through the server", () => {
  it.each(productDefaults.page.formats)("opens as one blank %s page with that format's own margins", async (format) => {
    const { deck, answer } = await create({ product: "page", format })
    expect(answer).toMatchObject({ ok: true })
    const own = productFormats.page.find(({ name }) => name === format)!
    const file = await opened(deck)
    expect(doom.deckOf(file).size).toEqual(own.size)
    expect(blankPages(file)).toEqual([0])
    const { result } = await execute(deck, layoutScript())
    expect(result).toEqual(Object.fromEntries(layoutNames.map((name) => [name, own.variables[name]])))
    const read = await execute(deck, "get()")
    expect((read.result as unknown as { size: object }).size).toEqual({ w: own.size.w, h: own.size.h })
  })

  it("adds a blank page for an agent, and takes it back with the run", async () => {
    const { deck } = await create({ product: "page", format: "poster" })
    const ran = await execute(deck, 'insert({ kind: "slide" })')
    expect(blankPages(await opened(deck))).toEqual([0, 0])
    const undone = await agent.callTool({ name: "airdesign_undo_run", arguments: { deck, runId: ran.runId } })
    expect(undone.structuredContent).toMatchObject({ ok: true })
    expect(blankPages(await opened(deck))).toEqual([0])
  })

  it("lays a page out as a page after an agent gives it a slide's size", async () => {
    const { deck } = await create({ product: "page", format: "square" })
    const { result } = await execute(deck, layoutScript("size: { w: 1920, h: 1080 }"))
    expect(result).toMatchObject({ "layout.margin.side": 142, "layout.region.body.y": 80 })
    const made = await create({})
    const slide = await execute(made.deck, layoutScript())
    expect(slide.result).toMatchObject({ "layout.margin.side": 120, "layout.region.body.y": 280 })
  })

  it("keeps the account's slide size for decks and never gives it to a page", async () => {
    expect(await stack.post(accountRoutes.format.path, { format: "standard" }, owner)).toMatchObject({ ok: true })
    expect(doom.deckOf(await opened((await create({})).deck)).size).toEqual({ w: 1440, h: 1080, product: "deck" })
    expect(doom.deckOf(await opened((await create({ product: "page" })).deck)).size).toEqual({
      w: 1414,
      h: 2000,
      product: "page",
    })
  })

  it.each([
    [{ format: "a4" }, "wide, standard"],
    [{ format: "letter" }, "wide, standard"],
    [{ product: "page", format: "wide" }, "a4, poster, square, portrait, story"],
  ] as const)("refuses a format the file's product lacks and names the ones it has: %j", async (asked, form) => {
    const { deck, answer } = await create(asked)
    expect(answer).toMatchObject({ ok: false, refusal: "field", field: "format", fault: "form", form })
    expect(await stack.post(doomRoutes.open.path, { deck }, owner)).toMatchObject({ ok: false })
  })
})
