import { doomRoutes, templateRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { seededDraw } from "@airdesign/doom/testing"
import { afterAll, beforeAll, expect, it } from "vitest"

import { startIds } from "./doom/doom-start.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack({ draw: seededDraw(7) })
  owner = await stack.person("marks")
})

afterAll(async () => {
  await stack.close()
})

const marks = { fills: true, "text.chars": true, opacity: true }

async function deckHolding(hand: object): Promise<string> {
  const deck = await stack.deckOf(owner)
  const cells = Object.fromEntries(Object.keys(hand).map((field) => [`hand.${field}`, 1]))
  await stack.admin.query(
    `update deck.doom_node set node = node || jsonb_build_object('hand', $3::jsonb), revs = revs || $4::jsonb
     where deck = $1 and id = $2`,
    [deck, startIds.title, JSON.stringify(hand), JSON.stringify(cells)],
  )
  return deck
}

const stored = async (deck: string) =>
  (await stack.admin.query("select id, node, revs from deck.doom_node where deck = $1 order by id", [deck])).rows

async function opened(deck: string) {
  const answer = await stack.post(doomRoutes.open.path, { deck }, owner)
  expect(answer.ok, JSON.stringify(answer)).toBe(true)
  return doom.readFold(answer.fold)
}

const anyMarks = (fold: doom.Doom | undefined) =>
  [...(fold?.nodes.values() ?? [])].some((node) => doom.propOf(node, "hand") !== undefined)

it("opens a deck whose layers carry marks, lands an edit beside them, and keeps them as stored", async () => {
  const deck = await deckHolding(marks)
  expect(doom.propOf((await opened(deck))?.nodes.get(startIds.title), "hand")).toEqual(marks)
  const title = (await stored(deck)).find((row) => row.id === startIds.title)
  expect(await stack.retitle(owner, deck, "Board pack")).toMatchObject({ ok: true })
  expect(await stack.edit(owner, deck, [{ node: startIds.deck, prop: "name", value: "Brand" }])).toMatchObject({
    ok: true,
  })
  const after = (await stored(deck)).find((row) => row.id === startIds.title)
  expect(after.node.hand).toEqual(marks)
  expect(after.revs).toMatchObject({ "hand.fills": 1, "hand.text.chars": 1, "hand.opacity": 1 })
  expect(after.node.text).not.toEqual(title.node.text)
  expect(doom.propOf((await opened(deck))?.nodes.get(startIds.title), "hand")).toEqual(marks)
})

it("lands a mark cell from the tab's edit route, and refuses a whole map and a slide's mark", async () => {
  const deck = await deckHolding(marks)
  const before = await stored(deck)
  for (const write of [
    { node: startIds.title, prop: "hand", value: { strokes: true } },
    { node: startIds.slide, prop: "hand.fills", value: true },
  ]) {
    const refused = await stack.edit(owner, deck, [write as never])
    expect(refused, write.prop).toMatchObject({ ok: false, refused: "shape" })
  }
  expect(await stored(deck)).toEqual(before)
  const landed = await stack.edit(owner, deck, [
    { node: startIds.title, prop: "hand.strokes", value: true },
    { node: startIds.title, prop: "hand.fills", value: null },
  ] as never)
  expect(landed).toMatchObject({ ok: true })
  expect(doom.propOf((await opened(deck))?.nodes.get(startIds.title), "hand")).toEqual({
    ...Object.fromEntries(Object.entries(marks).filter(([field]) => field !== "fills")),
    strokes: true,
  })
})

it("makes a template without the marks, and starts a deck from a template with the template's own marks", async () => {
  const deck = await deckHolding(marks)
  const made = await stack.post(templateRoutes.make.path, { deck, keepImages: false }, owner)
  expect(made.ok, JSON.stringify(made)).toBe(true)
  expect(anyMarks(await opened(made.template.deck as string))).toBe(false)
  const template = await stack.seedTemplate(deck, owner)
  expect(await stack.post(templateRoutes.publish.path, { template }, owner)).toMatchObject({ ok: true })
  const used = await stack.post(templateRoutes.use.path, { template }, owner)
  expect(used.ok, JSON.stringify(used)).toBe(true)
  const started = await opened(used.deck as string)
  expect(started).toBeDefined()
  expect(doom.propOf(started?.nodes.get(startIds.title), "hand")).toEqual(marks)
  expect(doom.propOf((await opened(deck))?.nodes.get(startIds.title), "hand")).toEqual(marks)
})
