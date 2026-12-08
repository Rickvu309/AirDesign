import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { applyValuing, foldToJson, testTheme } from "@airdesign/doom/testing"
import { variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"

import { callTool, type Answer, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const tools = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>
const start = () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "One", children: [] }] }).doom
const estimate = doom.measureWith({})

function agent() {
  const decks = memoryDecks(start)
  let minted = 0
  let calls = 0
  const session: Session = { agent: "values", name: "values", mint: () => `v${String((minted += 1))}` }
  const call = async (op: string, args: unknown): Promise<Answer> => {
    session.once = `values-${String((calls += 1))}`
    return callTool(tools[op] ?? op, args, session, decks)
  }
  return { decks, call }
}

const own = { "radius.card": 14, "gap.group": 32 }

const built = `const s = get().slides[0]
const row = insert({ parent: s, kind: "frame", name: "Row", layout: "row", gap: "{gap.group}", radius: "{radius.card}", fill: "background2", box: { x: 120, y: 300, w: 1200, h: 400 } })
insert({ parent: row, kind: "shape", name: "Inner", shape: "rect", radius: "{radius.card}", fill: "accent1" })
const s2 = insert({ kind: "slide" })
insert({ parent: s2, kind: "block", block: "recommendation" })`

function withOwnValues(fold: doom.Doom, values: Readonly<Record<string, number>>): doom.Doom {
  const deck = doom.deckNode(fold)!.id
  const cells = Object.entries(values).map(([name, value]) => ({ node: deck, prop: `values.${name}` as never, value }))
  const valued = (writes: readonly doom.Write[]) => {
    const author = { kind: "person", id: "door" } as const
    const next = applyValuing(fold, { once: "own-values", author, rev: doom.rev(fold.rev + 1), writes })
    if (doom.isRefusal(next)) throw new Error(JSON.stringify(next))
    return next
  }
  const held = valued(cells)
  const { theme, size, values: kept } = doom.deckOf(held)
  return valued([...cells, ...doom.reboundWrites(held, variablesOf(theme, size, kept))])
}

const looked = (fold: doom.Doom) => {
  const { theme, size, values } = doom.deckOf(fold)
  return { values, stale: doom.staleBindings(fold, variablesOf(theme, size, values)) }
}

const boundTo = (fold: doom.Doom, field: string, names: readonly string[]) =>
  [...fold.nodes.values()].flatMap((node) => {
    const name = doom.propOf(node, "bound")?.[field]
    return name !== undefined && names.includes(name) ? [node] : []
  })

const radiusUnder = (fold: doom.Doom, part: string) => {
  const { theme, size, values } = doom.deckOf(fold)
  return variablesOf(theme, size, values)[part]
}

const painted = (fold: doom.Doom) =>
  doom.slidesOf(fold).map((slide) => JSON.stringify(doom.resolveSlide(fold, slide.id, estimate)))

it("opens a deck holding its own values, resolves every bound radius and gap from them, and keeps them through a style switch", async () => {
  const by = agent()
  const made = await by.call("execute", { script: 'createDeck({ name: "Brand", style: "consulting" })' })
  const deck = made.fields.deck as doom.NodeId & string
  const placed = await by.call("execute", { deck, script: built })
  expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
  const fold = () => by.decks.decks.get(deck as never)!

  by.decks.decks.set(deck as never, withOwnValues(fold(), own))
  const opened = doom.readFold(JSON.parse(JSON.stringify(foldToJson(fold()))))
  if (opened === undefined) throw new Error("the deck did not open")
  expect(doom.deckOf(opened).values).toEqual(own)
  expect(looked(opened).stale).toEqual([])
  expect(painted(opened)).toEqual(painted(fold()))

  const cardParts = Object.keys(variablesOf(doom.deckOf(opened).theme, doom.deckOf(opened).size)).filter(
    (name) => name.startsWith("part.") && name.endsWith(".radius") && radiusUnder(opened, name) === 14,
  )
  const corners = boundTo(opened, "radius", ["radius.card", ...cardParts])
  const gaps = boundTo(opened, "layout.gap", ["gap.group"])
  expect(corners.length).toBeGreaterThan(2)
  expect(gaps.length).toBeGreaterThan(0)
  for (const node of corners) expect(doom.propOf(node, "radius"), node.id).toBe(14)
  for (const node of gaps)
    expect((doom.propOf(node, "layout") as { readonly gap?: unknown } | undefined)?.gap, node.id).toBe(32)

  const later = await by.call("execute", {
    deck,
    script: 'const s3 = insert({ kind: "slide" }); insert({ parent: s3, kind: "block", block: "code-block" })',
  })
  expect(later.ok, JSON.stringify(later.fields)).toBe(true)
  expect(looked(fold()).stale).toEqual([])
  expect(boundTo(fold(), "radius", cardParts).length).toBeGreaterThan(boundTo(opened, "radius", cardParts).length)

  const switched = await by.call("execute", { deck, script: 'variables({ style: "editorial" })' })
  expect(switched.ok, JSON.stringify(switched.fields)).toBe(true)
  expect(doom.deckOf(fold()).values).toEqual(own)
  expect(looked(fold()).stale).toEqual([])
  for (const node of boundTo(fold(), "radius", ["radius.card", ...cardParts]))
    expect(doom.propOf(node, "radius"), node.id).toBe(14)
  for (const node of boundTo(fold(), "layout.gap", ["gap.group"]))
    expect((doom.propOf(node, "layout") as { readonly gap?: unknown } | undefined)?.gap, node.id).toBe(32)
  const reopened = doom.readFold(JSON.parse(JSON.stringify(foldToJson(fold()))))
  if (reopened === undefined) throw new Error("the deck did not reopen")
  expect(painted(reopened)).toEqual(painted(fold()))
})

it("refuses every way an agent could write a deck's own values, over MCP and in Aira, and leaves the deck as it was", async () => {
  const by = agent()
  const made = await by.call("execute", { script: 'createDeck({ name: "Brand", style: "consulting" })' })
  const deck = made.fields.deck as string
  const fold = () => by.decks.decks.get(deck as never)!
  const before = JSON.stringify(foldToJson(fold()))
  const deckId = String(doom.deckNode(fold())!.id)
  const scripts = [
    'variables({ values: { "radius.card": 12 } })',
    'variables({ "radius.card": 12 })',
    'variables({ variables: { "radius.card": 12 } })',
    `update({ target: "${deckId}", values: { "radius.card": 12 } })`,
    `update({ target: "${deckId}", "values.radius.card": 12 })`,
    `update({ target: "${deckId}", props: { values: { "radius.card": 12 } } })`,
  ]
  for (const script of scripts) {
    const answer = await by.call("execute", { deck, script })
    expect(answer.ok, `${script} ${JSON.stringify(answer.fields)}`).toBe(false)
    expect(JSON.stringify(foldToJson(fold())), script).toBe(before)
  }
  const created = await by.call("execute", {
    script: 'createDeck({ name: "Own", style: "consulting", values: { "radius.card": 12 } })',
  })
  expect(created.ok, JSON.stringify(created.fields)).toBe(false)
})
