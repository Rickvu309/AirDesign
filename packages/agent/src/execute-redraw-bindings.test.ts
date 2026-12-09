import * as doom from "@airdesign/doom"
import { starts } from "@airdesign/doom/testing"
import { style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const estimate = doom.measureWith({})
const strip = "sizing.statStrip.minimum.strip.w"
const compact = "sizing.statStrip.minimum.compact.w"

it("keeps a stat strip's minimum width bound when a style switch redraws it in its other form", async () => {
  const decks = memoryDecks(
    () => doom.doomFromTree({ theme: style("consulting")!.theme, slides: [{ children: [] }] }).doom,
  )
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String(calls)}` }
  const call = (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    return callTool("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }, session, host)
  }
  const { deck, slides } = (await call("createDeck({})")).fields as { deck: string; slides: string[] }
  const placed = await call(
    `insert({ kind: "block", block: "stat-strip", parent: "${slides[0]!}", box: { x: 80, y: 200, w: 900 } })`,
    deck,
  )
  const root = (placed.fields as { result: string }).result as doom.NodeId
  const fold = () => decks.decks.get(deck as never)!
  const variables = () => {
    const { theme, size } = doom.deckOf(fold())
    return variablesOf(theme, size)
  }
  const landed = (writes: readonly doom.Write[], once: string) => {
    const landing = doom.land(fold(), writes, {
      author: { kind: "person", id: "person" },
      once,
      measure: estimate,
      starts,
    })
    if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
    ;(decks.decks as Map<unknown, doom.Doom>).set(deck, landing.after)
  }
  const node = fold().nodes.get(root)!
  expect(doom.propOf(node, "bound")?.["sizing.minW"]).toBe(strip)
  const origin = { ...doom.propOf(node, "origin")!, form: "compact" }
  const minW = variables()[compact] as number
  landed(
    [
      { node: root, prop: "sizing", value: { ...doom.propOf(node, "sizing")!, minW } },
      { node: root, prop: "origin", value: origin },
    ],
    "a run undo puts back the form",
  )
  landed(
    [
      { node: root, prop: "bound", value: doom.propOf(node, "bound")! },
      { node: root, prop: "origin", value: origin, base: fold().revs.get(root)!.get("origin")! },
    ],
    "and the binding",
  )

  landed(
    [{ node: doom.deckNode(fold())!.id, prop: "theme", value: style("clinical")!.theme }],
    "an old picker sets clinical",
  )
  expect((await call(`variables({ style: "house" })`, deck)).ok).toBe(true)
  const shown = fold().nodes.get(root)
  expect(doom.propOf(shown, "bound")?.["sizing.minW"]).toBe(strip)
  expect(doom.propOf(shown, "sizing")?.minW).toBe(variables()[strip])
  expect(doom.staleBindings(fold(), variables())).toEqual([])
})

async function deckWith(blocks: readonly string[]) {
  const decks = memoryDecks(
    () => doom.doomFromTree({ theme: style("consulting")!.theme, slides: [{ children: [] }] }).doom,
  )
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String(calls)}` }
  const call = (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    return callTool("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }, session, host)
  }
  const { deck, slides } = (await call("createDeck({})")).fields as { deck: string; slides: string[] }
  const roots: doom.NodeId[] = []
  for (const block of blocks) {
    const placed = await call(
      `insert({ kind: "block", block: "${block}", parent: "${slides[0]!}", box: { x: 80, y: 120, w: 1400 } })`,
      deck,
    )
    expect(placed.ok, `${block}: ${JSON.stringify(placed.fields)}`).toBe(true)
    roots.push((placed.fields as { result: string }).result as doom.NodeId)
  }
  const fold = () => decks.decks.get(deck as never)!
  const stale = () => {
    const { theme, size } = doom.deckOf(fold())
    return doom.staleBindings(fold(), variablesOf(theme, size))
  }
  const byHand = (writes: readonly doom.Write[]) => {
    const landing = doom.land(fold(), writes, {
      author: { kind: "person", id: "person" },
      once: `hand${String((calls += 1))}`,
      measure: estimate,
      starts,
    })
    if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
    ;(decks.decks as Map<unknown, doom.Doom>).set(deck, landing.after)
  }
  return { call: (script: string) => call(script, deck), roots, fold, stale, byHand }
}

const minimums = (fold: doom.Doom, roots: readonly doom.NodeId[]) =>
  roots.map((root) => doom.propOf(fold.nodes.get(root), "bound")?.["sizing.minW"])

it("keeps every block's minimum width bound through style switches", async () => {
  const blocks = ["stat-strip", "funnel", "process-flow", "swot", "capability-map"]
  const deck = await deckWith(blocks)
  const before = minimums(deck.fold(), deck.roots)
  expect(before.filter((name) => typeof name === "string").length).toBeGreaterThanOrEqual(3)
  for (const old of ["clinical", "editorial", "midnight", "consulting"]) {
    deck.byHand([{ node: doom.deckNode(deck.fold())!.id, prop: "theme", value: style(old)!.theme }])
    expect((await deck.call(`variables({ style: "house" })`)).ok).toBe(true)
    const next = `${old} to house`
    expect(
      minimums(deck.fold(), deck.roots).map((name) => typeof name),
      next,
    ).toEqual(before.map((name) => typeof name))
    expect(deck.stale(), next).toEqual([])
  }
})

it("fades a bar to its style's value and binds it when a data change moves the focus off it", async () => {
  const deck = await deckWith(["bar"])
  const [root] = deck.roots
  const rows = [
    ["France", 268],
    ["Germany", 412],
    ["Spain", 164],
  ]
  expect(
    (await deck.call(`update({ target: "${root!}", props: { rows: ${JSON.stringify(rows)}, focus: "France" } })`)).ok,
  ).toBe(true)
  const france = [...deck.fold().nodes.values()].find(
    (node) => doom.isLive(node) && doom.propOf(node, "name") === "Bar: France",
  )!.id
  expect(doom.propOf(deck.fold().nodes.get(france), "bound")?.opacity).toBeUndefined()
  expect(
    (await deck.call(`update({ target: "${root!}", props: { rows: ${JSON.stringify(rows)}, focus: "Germany" } })`)).ok,
  ).toBe(true)
  expect(doom.propOf(deck.fold().nodes.get(france), "bound")?.opacity).toBe("part.bar.faded")
  expect(deck.stale()).toEqual([])
})

it("drops a bar's binding when a person sets its opacity by hand", async () => {
  const deck = await deckWith(["bar"])
  const faded = [...deck.fold().nodes.values()].find(
    (node) => doom.isLive(node) && doom.propOf(node, "bound")?.opacity !== undefined,
  )!.id
  deck.byHand([{ node: faded, prop: "opacity", value: 0.6 }])
  const bar = deck.fold().nodes.get(faded)
  expect([doom.propOf(bar, "opacity"), doom.propOf(bar, "bound")?.opacity]).toEqual([0.6, undefined])
  expect(deck.stale()).toEqual([])
})
