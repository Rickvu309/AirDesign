import * as doom from "@airdesign/doom"
import { starts, testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const estimate = doom.measureWith({})
const placedRows = [
  ["France", 268],
  ["Germany", 412],
  ["Spain", 164],
]
const changedRows = [
  ["France", 300],
  ["Germany", 412],
  ["Spain", 164],
]
const laterRows = [
  ["France", 310],
  ["Germany", 420],
  ["Spain", 170],
  ["Italy", 90],
]

async function barChart() {
  const decks = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String(calls)}` }
  const call = (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    return callTool("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }, session, host)
  }
  const made = (await call("createDeck({})")).fields as { deck: string; slides: string[] }
  const placed = await call(
    `insert({ kind: "block", block: "bar", parent: "${made.slides[0]!}", title: "Sales", rows: ${JSON.stringify(placedRows)}, focus: "Germany" })`,
    made.deck,
  )
  const root = (placed.fields as { result: string }).result as doom.NodeId
  const fold = () => decks.decks.get(made.deck as never)!
  const france = [...fold().nodes.values()].find(
    (node) => doom.isLive(node) && doom.propOf(node, "name") === "Bar: France",
  )!.id
  const fill = () => JSON.stringify(doom.propOf(fold().nodes.get(france), "fills"))
  const shown = () => {
    const bar = fold().nodes.get(france)
    return {
      radius: doom.propOf(bar, "radius"),
      linked: doom.propOf(fold().nodes.get(root), "origin") !== undefined,
    }
  }
  const opacity = () => doom.propOf(fold().nodes.get(france), "opacity")
  const byHand = (prop: "radius" | "fills", value: unknown) => {
    const landing = doom.land(fold(), [{ node: france, prop, value } as doom.Write], {
      author: { kind: "person", id: "person" },
      once: `hand${String((calls += 1))}`,
      measure: estimate,
      starts,
    })
    if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
    ;(decks.decks as Map<unknown, doom.Doom>).set(made.deck, landing.after)
  }
  return { root, france, call: (script: string) => call(script, made.deck), shown, fill, opacity, byHand }
}

const data = (root: string, rows: unknown) => `update({ target: "${root}", props: { rows: ${JSON.stringify(rows)} } })`
const rounded = (bar: string) => `update({ target: "${bar}", radius: 6 })`
const accent = (bar: string) => `update({ target: "${bar}", fill: "accent3" })`
const faint = (bar: string) => `update({ target: "${bar}", opacity: 0.9 })`
const styleSwitch = `variables({ style: "clinical" })`
const drawn = { radius: 0, linked: true }
const setAndUnlinked = { radius: 6, linked: false }

describe("one agent call ends as its operations would end as separate calls", () => {
  it("unlinks the block when a data change is followed by a look the block does not keep, so the next data change is refused and the look stays", async () => {
    const chart = await barChart()
    expect(chart.shown()).toEqual(drawn)
    expect((await chart.call(`${data(chart.root, changedRows)}; ${rounded(chart.france)}`)).ok).toBe(true)
    expect(chart.shown()).toEqual(setAndUnlinked)
    const later = await chart.call(data(chart.root, laterRows))
    expect(later.ok).toBe(false)
    expect(later.fields).toMatchObject({
      field: "target",
      note: expect.stringMatching(/^Nothing landed\. .*Choose a block to update its props\. .*detached it\./u),
    })
    expect(chart.shown()).toEqual(setAndUnlinked)
  })

  it("refuses a data change that follows a look the block does not keep, naming the operation and why, and lands nothing", async () => {
    const chart = await barChart()
    const answer = await chart.call(`${rounded(chart.france)}; ${data(chart.root, changedRows)}`)
    expect(answer.ok).toBe(false)
    expect(answer.fields).toMatchObject({
      op: 2,
      verb: "update",
      field: "target",
      note: expect.stringMatching(
        /^Nothing landed\. Operation 2 \(update\).*Operation 1 detached this one by changing a layer inside it/u,
      ),
    })
    expect(chart.shown()).toEqual(drawn)
  })

  it("keeps a look set in the same call as a data change, in either order, when the block keeps that look", async () => {
    for (const order of ["data first", "look first"]) {
      const chart = await barChart()
      const steps = [data(chart.root, changedRows), accent(chart.france), faint(chart.france)]
      const script = (order === "data first" ? steps : steps.toReversed()).join("; ")
      expect((await chart.call(script)).ok, order).toBe(true)
      expect((await chart.call(data(chart.root, laterRows))).ok, order).toBe(true)
      expect(chart.shown().linked, order).toBe(true)
      expect([chart.fill(), chart.opacity()], order).toEqual([expect.stringContaining("accent3"), 0.9])
    }
  })

  it.each([
    ["a data change, then the look, then a style switch", "data+look", "style", setAndUnlinked],
    ["the look alone, then a style switch", "look", "style", setAndUnlinked],
    ["the look by hand, then a style switch", "hand", "style", setAndUnlinked],
  ])("keeps the look after %s", async (_name, first, second, wanted) => {
    const chart = await barChart()
    if (first === "hand") chart.byHand("radius", 6)
    else
      expect(
        (
          await chart.call(
            first === "look" ? rounded(chart.france) : `${data(chart.root, changedRows)}; ${rounded(chart.france)}`,
          )
        ).ok,
      ).toBe(true)
    expect((await chart.call(second === "style" ? styleSwitch : data(chart.root, laterRows))).ok).toBe(true)
    expect(chart.shown()).toEqual(wanted)
  })

  it.each(["the look alone", "the look by hand"])(
    "refuses a later data change after %s, because the look unlinked the block",
    async (first) => {
      const chart = await barChart()
      if (first === "the look by hand") chart.byHand("radius", 6)
      else expect((await chart.call(rounded(chart.france))).ok).toBe(true)
      const later = await chart.call(data(chart.root, laterRows))
      expect(later.ok).toBe(false)
      expect(later.fields).toMatchObject({
        field: "target",
        note: expect.stringMatching(/^Nothing landed\. .*Choose a block to update its props\. .*detached it\./u),
      })
      expect(chart.shown()).toEqual(setAndUnlinked)
    },
  )
})
