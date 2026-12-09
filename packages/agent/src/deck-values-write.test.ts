import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { startRules, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"

import { callTool, type Answer, type Session } from "./index.js"
import { brandHex, inkHex } from "./testing/deck-values-art.js"
import { memoryDecks } from "./testing/memory-decks.js"

const tools = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>
const start = () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "One", children: [] }] }).doom

function agent() {
  const decks = memoryDecks(start)
  let minted = 0
  let calls = 0
  const session: Session = { agent: "brand", name: "brand", mint: () => `b${String((minted += 1))}` }
  const call = async (op: string, args: unknown): Promise<Answer> => {
    session.once = `brand-${String((calls += 1))}`
    return callTool(tools[op] ?? op, args, session, decks)
  }
  return { decks, call }
}

const brand = { "radius.card": 14, "gap.group": 32 }

const built = `const s = get().slides[0]
const row = insert({ parent: s, kind: "frame", name: "Row", layout: "row", gap: "{gap.group}", radius: "{radius.card}", fill: "background2", box: { x: 120, y: 300, w: 1200, h: 400 } })
insert({ parent: row, kind: "shape", name: "Inner", shape: "rect", radius: "{radius.card}", fill: "accent1" })
for (const block of ["recommendation", "card-grid", "agenda"]) insert({ parent: insert({ kind: "slide" }), kind: "block", block })`

const stale = (fold: doom.Doom) => {
  const { theme, size, values } = doom.deckOf(fold)
  return doom.staleBindings(fold, variablesOf(theme, size, values))
}

const boundTo = (fold: doom.Doom, field: string, names: readonly string[]) =>
  [...fold.nodes.values()].filter((node) => {
    const name = doom.propOf(node, "bound")?.[field]
    return name !== undefined && names.includes(name)
  })

const cardParts = (fold: doom.Doom) => {
  const { theme, size } = doom.deckOf(fold)
  const plain = variablesOf(theme, size)
  return Object.keys(plain).filter((name) => /^part\..*radius$/.test(name) && plain[name] === plain["radius.card"])
}

const gapOf = (node: doom.Node) => (doom.propOf(node, "layout") as { readonly gap?: unknown } | undefined)?.gap

it("lets an agent set a brand's radius and spacing: every bound layer follows, and a style switch keeps them", async () => {
  const by = agent()
  const made = await by.call("execute", { script: 'createDeck({ name: "Brand", style: "consulting" })' })
  const deck = made.fields.deck as string
  const fold = () => by.decks.decks.get(deck as never)!
  const placed = await by.call("execute", { deck, script: built })
  expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
  const corners = [...cardParts(fold()), "radius.card"]

  const set = await by.call("execute", { deck, script: `variables({ values: ${JSON.stringify(brand)} }).values` })
  expect(set.ok, JSON.stringify(set.fields)).toBe(true)
  expect(set.fields.result).toEqual(brand)
  expect(doom.deckOf(fold()).values).toEqual(brand)
  expect(stale(fold())).toEqual([])
  expect(boundTo(fold(), "radius", corners).length).toBeGreaterThan(2)
  for (const node of boundTo(fold(), "radius", corners)) expect(doom.propOf(node, "radius"), node.id).toBe(14)
  expect(boundTo(fold(), "layout.gap", ["gap.group"]).length).toBeGreaterThan(1)
  for (const node of boundTo(fold(), "layout.gap", ["gap.group"])) expect(gapOf(node), node.id).toBe(32)

  const switched = await by.call("execute", { deck, script: 'variables({ style: "editorial" }).values' })
  expect(switched.fields.result).toEqual(brand)
  expect(stale(fold())).toEqual([])
  for (const node of boundTo(fold(), "radius", corners)) expect(doom.propOf(node, "radius"), node.id).toBe(14)
  for (const node of boundTo(fold(), "layout.gap", ["gap.group"])) expect(gapOf(node), node.id).toBe(32)

  const later = await by.call("execute", {
    deck,
    script: 'insert({ parent: insert({ kind: "slide" }), kind: "block", block: "card-grid" })',
  })
  expect(later.ok, JSON.stringify(later.fields)).toBe(true)
  expect(stale(fold())).toEqual([])

  const read = await by.call("execute", { deck, script: "variables({}).values" })
  expect(read.fields.result).toEqual(brand)

  const undone = await by.call("undo_run", { deck, runId: set.fields.runId })
  expect(undone.ok, JSON.stringify(undone.fields)).toBe(true)
  expect(doom.deckOf(fold()).values).toBeUndefined()
  expect(stale(fold())).toEqual([])
})

const many = (count: number) =>
  `Object.fromEntries(Object.keys(variables({})).filter((name) => name.startsWith("sizing.")).slice(0, ${String(count)}).map((name) => [name, 1]))`

it.each([
  ["__proto__", '{ ["__proto__"]: 4 }', /__proto__ is not a variable name/],
  ["a colour that is not one", '{ "color.series.7": "blue-ish" }', /color\.series\.7 takes a color, not "blue-ish"/],
  ["a million", '{ "radius.card": 1000000 }', /radius\.card takes a number from 0 to 100000, not 1000000/],
  ["a string for a number", '{ "gap.group": "32px" }', /gap\.group takes a number from 0 to 100000, not "32px"/],
  ["a negative corner", '{ "radius.card": -5 }', /takes a number from 0 to 100000, not -5/],
  ["a body width of zero", '{ "layout.region.body.w": 0 }', /takes a number above 0, up to 100000, not 0/],
  ["a theme colour", `{ "color.palette.accent1": "${inkHex}" }`, /Set it with colors: \{ accent1: "#rrggbb" \}/],
  ["a theme font", '{ "font.heading": "Inter" }', /Set it with fonts: \{ heading: "<family>" \}/],
  ["a text style", '{ "text.body": 12 }', /choose a style or variant instead/],
  ["a new name", '{ "radius.brand": 10 }', /radius\.brand is not one of this deck's variables/],
  ["a name in no category", '{ "foo.bar": 1 }', /foo\.bar is not a variable name/],
  ["an empty map", "{}", /An object of variable name to value/],
  ["a list", "[1]", /An object of variable name to value/],
  ["257 names", many(257), /at most 256 own values/],
])("refuses %s in values, names the entry and what to send, and lands nothing", async (_, values, note) => {
  const by = agent()
  const made = await by.call("execute", { script: 'createDeck({ name: "Brand", style: "consulting" })' })
  const deck = made.fields.deck as string
  const before = by.decks.decks.get(deck as never)
  const answer = await by.call("execute", { deck, script: `variables({ values: ${values} })` })
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(false)
  expect(String(answer.fields.note)).toMatch(/^Nothing landed\./)
  expect(String(answer.fields.note)).toMatch(note)
  expect(by.decks.decks.get(deck as never)).toBe(before)
})

it.each([
  ["NaN", "NaN"],
  ["1 / 0", "Infinity"],
  ["-1 / 0", "-Infinity"],
])(
  "refuses %s from a script's arithmetic instead of reading it as null, which would clear the name",
  async (sent, shown) => {
    const by = agent()
    const made = await by.call("execute", { script: 'createDeck({ name: "Brand", style: "consulting" })' })
    const deck = made.fields.deck as string
    await by.call("execute", { deck, script: `variables({ values: ${JSON.stringify(brand)} }); 1` })
    const answer = await by.call("execute", {
      deck,
      script: `variables({ values: { "radius.card": ${sent} } }).values`,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(false)
    expect(String(answer.fields.note)).toContain(`radius.card takes a number from 0 to 100000, not "${shown}".`)
    expect(doom.deckOf(by.decks.decks.get(deck as never)!).values).toEqual(brand)
  },
)

it("reads corners and colours against the deck's own look, the style plus the deck's values, in findings and in edit answers", async () => {
  const by = agent()
  const made = await by.call("execute", { script: 'createDeck({ name: "Brand", style: "consulting" })' })
  const deck = made.fields.deck as string
  const shapes = `const s = get().slides[0]
insert({ parent: s, kind: "shape", name: "Fourteen", shape: "rect", radius: 14, fill: "${brandHex}", box: { x: 100, y: 100, w: 200, h: 200 } })
insert({ parent: s, kind: "shape", name: "Thirteen", shape: "rect", radius: 13, fill: "accent1", box: { x: 400, y: 100, w: 200, h: 200 } })`
  const notes = (answer: Answer) =>
    ((answer.fields.problems ?? []) as readonly { readonly note: string }[]).map(({ note }) => note).join("\n")
  const plain = await by.call("execute", { deck, script: shapes })
  expect(notes(plain)).toMatch(/radius 14 is off the deck's corner scale; the nearest is 16/)
  expect(notes(plain)).toMatch(/radius 13 is off the deck's corner scale/)
  expect(notes(plain)).toContain(`${brandHex} is not a theme colour`)
  await by.call("execute", {
    deck,
    script: `variables({ values: { "radius.card": 14, "color.series.7": "${brandHex}" } })`,
  })
  const found = await by.call("execute", { deck, script: "findings({}).findings.map((f) => f.note).join('\\n')" })
  expect(String(found.fields.result)).not.toMatch(/radius 14 is off/)
  expect(String(found.fields.result)).toMatch(/radius 13 is off the deck's corner scale; the nearest is 1[24]\./)
  expect(String(found.fields.result)).not.toContain(brandHex)
  const again = await by.call("execute", { deck, script: shapes })
  expect(notes(again)).not.toMatch(/radius 14 is off/)
  expect(notes(again)).toMatch(/radius 13 is off the deck's corner scale; the nearest is 1[24]\./)
})

it("pastes a layer bound to a name into another deck at that deck's value, either way", async () => {
  const by = agent()
  const made = async (values: string) => {
    const created = await by.call("execute", { script: 'createDeck({ name: "Paste", style: "consulting" })' })
    const deck = created.fields.deck as string
    await by.call("execute", { deck, script: built })
    if (values !== "") await by.call("execute", { deck, script: `variables({ values: ${values} })` })
    return by.decks.decks.get(deck as never)!
  }
  const branded = await made(JSON.stringify(brand))
  const plain = await made("")
  let minted = 0
  const paste = (from: doom.Doom, into: doom.Doom) => {
    const row = [...from.nodes.values()].find((node) => doom.propOf(node, "name") === "Row")!
    const slide = doom.slidesOf(into)[0]!.id
    const copies = doom.pasteWrites({ view: from, roots: [row.id] }, into, slide, () =>
      doom.nodeId(`p:${String((minted += 1))}`),
    )
    const landed = doom.land(into, copies.writes, {
      author: { kind: "person", id: "tab" },
      once: `paste-${String(minted)}`,
      measure: doom.measureWith({}),
      starts: startRules,
      variables: variablesOf,
    })
    if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
    const pasted = landed.after.nodes.get(copies.writes[0]!.node)!
    return { radius: doom.propOf(pasted, "radius"), gap: gapOf(pasted), stale: stale(landed.after) }
  }
  const { theme, size } = doom.deckOf(plain)
  const look = variablesOf(theme, size)
  expect([look["radius.card"], look["gap.group"]]).not.toEqual([brand["radius.card"], brand["gap.group"]])
  expect(paste(branded, plain)).toEqual({ radius: look["radius.card"], gap: look["gap.group"], stale: [] })
  expect(paste(plain, branded)).toEqual({ radius: 14, gap: 32, stale: [] })
})

it("redraws a block whose drawing reads a value no field binds, as the same block placed after the set draws", async () => {
  const drawn = async (order: "before" | "after") => {
    const by = agent()
    const made = await by.call("execute", { script: 'createDeck({ name: "Dots", style: "consulting" })' })
    const deck = made.fields.deck as string
    const set = 'variables({ values: { "space.800": 96 } })'
    const place = 'insert({ parent: get().slides[0], kind: "block", block: "dot-plot" })'
    const first = await by.call("execute", { deck, script: order === "before" ? place : set })
    const second = await by.call("execute", { deck, script: order === "before" ? set : place })
    const block = String((order === "before" ? first : second).fields.result)
    const read = await by.call("execute", { deck, script: `get({ target: "${block}" }).layers` })
    return String(read.fields.result).replaceAll(/[a-z0-9]{12}:\d+/g, "id")
  }
  const placedBefore = await drawn("before")
  expect(placedBefore).toBe(await drawn("after"))
  const plain = agent()
  const made = await plain.call("execute", { script: 'createDeck({ name: "Dots", style: "consulting" })' })
  const unset = await plain.call("execute", {
    deck: made.fields.deck,
    script: 'get({ target: insert({ parent: get().slides[0], kind: "block", block: "dot-plot" }) }).layers',
  })
  expect(placedBefore).not.toBe(String(unset.fields.result).replaceAll(/[a-z0-9]{12}:\d+/g, "id"))
})

it("keeps a chart's gap bound when its redraw is undone after the deck's own value it was drawn at was undone", async () => {
  const by = agent()
  const made = await by.call("execute", { script: 'createDeck({ name: "Chart", style: "consulting" })' })
  const deck = made.fields.deck as string
  const fold = () => by.decks.decks.get(deck as never)!
  const placed = await by.call("execute", {
    deck,
    script: 'insert({ parent: get().slides[0], kind: "block", block: "bar" })',
  })
  const chart = String(placed.fields.result) as doom.NodeId
  const set = await by.call("execute", { deck, script: 'variables({ values: { "gap.group": 32 } }); 1' })
  const redraw = await by.call("execute", {
    deck,
    script: `update({ target: "${chart}", props: { title: "Sales by region" } })`,
  })
  expect(redraw.ok, JSON.stringify(redraw.fields)).toBe(true)
  expect(gapOf(fold().nodes.get(chart)!)).toBe(32)
  expect((await by.call("undo_run", { deck, runId: set.fields.runId })).ok).toBe(true)
  expect(gapOf(fold().nodes.get(chart)!)).toBe(24)
  expect((await by.call("undo_run", { deck, runId: redraw.fields.runId })).ok).toBe(true)
  const node = fold().nodes.get(chart)!
  expect(doom.propOf(node, "bound")?.["layout.gap"]).toBe("gap.group")
  expect(gapOf(node)).toBe(24)
  expect(stale(fold())).toEqual([])
})
