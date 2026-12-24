import { accountRoutes, deckRoutes, doomRoutes, productDefaults } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { seededDraw } from "@airdesign/doom/testing"
import { productFormats } from "@airdesign/taste"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { type Answer, type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person
let agent: Client

beforeAll(async () => {
  stack = await sharingStack({ draw: seededDraw(23) })
})

afterAll(() => stack.close())

beforeEach(async () => {
  owner = await stack.person("owner")
  agent = new Client({ name: "airdesign-test", version: "0.0.0" })
  await agent.connect(
    new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
      requestInit: { headers: { cookie: owner.cookie } },
    }),
  )
})

afterEach(() => agent.close())

const call = async (name: string, args: Record<string, unknown>) =>
  (await agent.callTool({ name, arguments: args })).structuredContent as Answer

const execute = (script: string) => call("airdesign_execute", { script })

async function opened(deck: string): Promise<doom.Doom> {
  const fold = doom.readFold((await stack.post(doomRoutes.open.path, { deck }, owner)).fold)
  if (fold === undefined) throw new Error("no file")
  return fold
}

async function made(script: string) {
  const answer = await execute(script)
  expect(answer, JSON.stringify(answer)).toMatchObject({ ok: true })
  return { answer, file: await opened(answer.deck) }
}

const layersOn = (file: doom.Doom) => doom.slidesOf(file).map(({ id }) => doom.childrenOf(file, id).length)
const files = async () => (await stack.post(deckRoutes.list.path, {}, owner)).decks.length as number

describe("a page an agent makes", () => {
  it.each(productDefaults.page.formats)("is one blank page at the size of %s", async (format) => {
    const { size } = productFormats.page.find(({ name }) => name === format)!
    const { answer, file } = await made(`createDeck({ product: "page", format: "${format}", name: "Fair" })`)
    expect(answer).toMatchObject({ name: "Fair", product: "page", size: { w: size.w, h: size.h } })
    expect(doom.deckOf(file).size).toEqual(size)
    expect(layersOn(file)).toEqual([0])
  })

  it("takes a size of its own, for a page and for a deck", async () => {
    const page = await made('createDeck({ product: "page", size: { w: 1500, h: 500 } })')
    expect(doom.deckOf(page.file).size).toEqual({ w: 1500, h: 500, product: "page" })
    expect(layersOn(page.file)).toEqual([0])
    const deck = await made("createDeck({ size: { w: 1280, h: 720 } })")
    expect(doom.deckOf(deck.file).size).toEqual({ w: 1280, h: 720, product: "deck" })
  })

  it("starts Portrait whatever slide size the account keeps, which still sets a new deck's", async () => {
    expect(await stack.post(accountRoutes.format.path, { format: "standard" }, owner)).toMatchObject({ ok: true })
    const page = await made('createDeck({ product: "page" })')
    expect(doom.deckOf(page.file).size).toEqual({ w: 1080, h: 1350, product: "page" })
    const deck = await made("createDeck()")
    expect(doom.deckOf(deck.file).size).toEqual({ w: 1440, h: 1080, product: "deck" })
  })

  it("leaves a deck as it was: wide, with its title placeholders", async () => {
    const { answer, file } = await made("createDeck()")
    expect(answer).toMatchObject({ name: "Blank deck", product: "deck", size: { w: 1920, h: 1080 } })
    expect(layersOn(file)).toEqual([2])
  })

  it("is emptied by undoing the run that made and filled it, and filled again by redoing it", async () => {
    const { answer, file } = await made(`createDeck({ product: "page", format: "story" })
insert({ parent: get().slides[0], kind: "text", textStyle: "title", text: "Doors open at nine" })`)
    expect(answer.note).toMatch(/^Made the page\. Landed as one undo step\./)
    expect(layersOn(file)).toEqual([1])
    const run = { deck: answer.deck, runId: answer.runId }
    expect(await call("airdesign_undo_run", run)).toMatchObject({ ok: true })
    const undone = await opened(answer.deck)
    expect(layersOn(undone)).toEqual([0])
    expect(doom.deckOf(undone).size).toEqual({ w: 1080, h: 1920, product: "page" })
    expect(await call("airdesign_undo_run", { ...run, redo: true })).toMatchObject({ ok: true })
    expect(layersOn(await opened(answer.deck))).toEqual([1])
  })

  it.each([
    ['{ product: "poster" }', "field product. The wrong form. Accepted form: deck, page"],
    ['{ product: "page", format: "wide" }', "Accepted form: portrait, square, story, a4, poster"],
    ['{ product: "deck", format: "a4" }', "Accepted form: wide, standard"],
    ['{ format: "a4" }', 'a4 is a page: add product: "page".'],
    ['{ product: "page", format: "a4", size: { w: 90, h: 90 } }', "Send format or size, not both."],
    ['{ product: "page", size: { w: 90.5, h: 90 } }', "Accepted form: { w, h } in whole pixels."],
    ['{ product: "page", size: { w: 0, h: 90 } }', "A number from 1 to 100000."],
    ["{ width: 90, height: 90 }", "createDeck takes name, product, style, format, size, template and from."],
    ['{ template: "tabc123", product: "page" }', "send template without product, style, format or size."],
  ])("is not made from createDeck(%s), and the answer says why", async (fields, words) => {
    const answer = await execute(`createDeck(${fields})`)
    expect(answer).toMatchObject({ ok: false, refusal: "field" })
    expect(answer.note).toContain(words)
    expect(await files()).toBe(0)
  })
})
