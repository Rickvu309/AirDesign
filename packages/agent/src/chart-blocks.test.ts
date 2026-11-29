import * as doom from "@airdesign/doom"
import { styles } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { testTheme } from "@airdesign/doom/testing"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Rows = readonly (readonly [string, number])[]

const estimate = doom.measureWith({})
const right = (box: Box) => box.x + box.w
const bottom = (box: Box) => box.y + box.h

async function placed(style: string, block: string, props: object) {
  const decks = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  const call = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const answer = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    return answer.fields as Record<string, any>
  }
  const { deck, slides } = await call(`createDeck({ style: "${style}" })`)
  const answer = await call(
    `insert({ kind: "block", block: "${block}", parent: "${slides[0]}", ...${JSON.stringify(props)} })`,
    deck,
  )
  const fold = decks.decks.get(deck as never)!
  const boxes = doom.solveLayout(fold, slides[0], estimate)
  const plot = doom.childrenOf(fold, answer.result as doom.NodeId)[1]!
  const layers = new Map(doom.childrenOf(fold, plot.id).map((node) => [doom.propOf(node, "name")!, node]))
  const layer = (name: string) => layers.get(name)!
  return {
    problems: answer.problems as unknown[],
    plot: boxes.get(plot.id)!,
    at: (name: string): Box => boxes.get(layer(name).id)!,
    chars: (name: string) => doom.propOf(layer(name), "text")?.chars,
    lit: (name: string) =>
      doom.propOf(layer(name), "fills")?.[0]?.kind === "solid" && doom.propOf(layer(name), "opacity") === undefined,
  }
}

const ranked = (rows: Rows) =>
  rows.toSorted((a, b) => Number(a[0] === "Other") - Number(b[0] === "Other") || b[1] - a[1])

const bars: Readonly<Record<string, { readonly rows: Rows; readonly focus: string; readonly suffix?: string }>> = {
  sample: {
    rows: [
      ["France", 268],
      ["Germany", 412],
      ["Spain", 164],
      ["United Kingdom", 231],
      ["Italy", 120],
      ["Other", 96],
    ],
    focus: "Germany",
  },
  "3 rows": {
    rows: [
      ["Canada", 940],
      ["Japan", 377],
      ["Brazil", 12],
    ],
    focus: "Japan",
  },
  "10 rows": {
    rows: [
      ["Brazil", 12],
      ["Canada", 940],
      ["Japan", 377],
      ["Other", 55],
      ["South Africa", 61],
      ["Mexico", 503],
      ["India", 218],
      ["France", 268],
      ["Spain", 164],
      ["Italy", 120],
    ],
    focus: "India",
  },
  "long labels": {
    rows: [
      ["North America and the wider region", 940],
      ["Asia Pacific and the wider region", 377],
      ["Latin America and the wider region", 120],
      ["Middle East and the wider region", 61],
    ],
    focus: "Asia Pacific and the wider region",
  },
  "bold percentages": {
    rows: [
      ["Search", 100],
      ["Reports", 38],
      ["Alerts", 29],
      ["Exports", 24],
    ],
    focus: "Search",
    suffix: "%",
  },
}

const columns: Readonly<Record<string, { readonly rows: Rows; readonly focus: string }>> = {
  sample: {
    rows: [
      ["Q1 25", 38],
      ["Q2 25", 41],
      ["Q3 25", 43],
      ["Q4 25", 46],
      ["Q1 26", 48],
      ["Q2 26", 52],
      ["Q3 26", 55],
      ["Q4 26", 59],
    ],
    focus: "Q4 26",
  },
  "3 rows": {
    rows: [
      ["2024", 61],
      ["2025", 940],
      ["2026E", 880],
    ],
    focus: "2025",
  },
  "10 rows": {
    rows: [
      ["2017", 12],
      ["2018", 48],
      ["2019", 95],
      ["2020", 61],
      ["2021", 230],
      ["2022", 377],
      ["2023", 503],
      ["2024", 618],
      ["2025", 940],
      ["2026E", 880],
    ],
    focus: "2025",
  },
  "long labels": {
    rows: [
      ["First half 2024", 230],
      ["Second half 2024", 377],
      ["First half 2025", 503],
      ["Second half 2025E", 618],
    ],
    focus: "First half 2025",
  },
}

describe("an agent places a bar chart block", () => {
  for (const [variant, data] of Object.entries(bars))
    for (const { id } of styles)
      it(`${variant}, ${id}: no problems, ranked bars from the zero line, values past their ends`, async () => {
        const chart = await placed(id, "bar", data)
        expect(chart.problems).toEqual([])
        const order = ranked(data.rows)
        const zero = chart.at("Zero line")
        order.forEach(([name, value], i) => {
          const at = String(i + 1)
          expect(chart.chars(`Name ${at}`)).toBe(name)
          expect(chart.chars(`Value ${at}`)).toBe(`${String(value)}${data.suffix ?? ""}`)
          expect(chart.at(`Bar ${at}`).x).toBeCloseTo(right(zero))
          expect(chart.at(`Bar ${at}`).w).toBeCloseTo((chart.at("Bar 1").w * value) / order[0]![1])
          expect(chart.at(`Value ${at}`).x).toBeCloseTo(right(chart.at(`Bar ${at}`)))
          expect(right(chart.at(`Value ${at}`))).toBeLessThanOrEqual(chart.plot.w + 1e-9)
          expect(chart.lit(`Bar ${at}`), name).toBe(name === data.focus)
        })
      })
})

describe("an agent places a column chart block", () => {
  for (const [variant, data] of Object.entries(columns))
    for (const { id } of styles)
      it(`${variant}, ${id}: no problems, periods in order, columns on the zero line in proportion`, async () => {
        const chart = await placed(id, "column", data)
        expect(chart.problems).toEqual([])
        const zero = chart.at("Zero line")
        const tallest = Math.max(...data.rows.map(([, value]) => value))
        const top = Math.max(...data.rows.map((_, i) => chart.at(`Column ${String(i + 1)}`).h))
        data.rows.forEach(([name, value], i) => {
          const at = String(i + 1)
          expect(chart.chars(`Name ${at}`)).toBe(name)
          expect(bottom(chart.at(`Column ${at}`))).toBeCloseTo(zero.y)
          expect(chart.at(`Column ${at}`).h).toBeCloseTo((top * value) / tallest)
          expect(bottom(chart.at(`Value ${at}`))).toBeCloseTo(chart.at(`Column ${at}`).y)
          expect(chart.lit(`Column ${at}`), name).toBe(name === data.focus)
        })
      })
})

it("refuses a focus that is not a row, naming the property", async () => {
  const decks = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  const session: Session = { agent: "aira", mint: () => "minted", once: "one" }
  const made = await callTool("airdesign_execute", { script: "createDeck({})" }, session, host)
  const { deck, slides } = made.fields as { deck: string; slides: string[] }
  const answer = await callTool(
    "airdesign_execute",
    { deck, script: `insert({ kind: "block", block: "bar", parent: "${slides[0]}", focus: "Japan" })` },
    { ...session, once: "two" },
    host,
  )
  expect(answer.ok).toBe(false)
  expect(answer.fields).toMatchObject({
    field: "focus",
    note: expect.stringContaining('bar: focus must be "" or one of'),
  })
})

it("keeps a hand-edited header and name when the agent updates the rows", async () => {
  const decks = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String(calls)}` }
  const call = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const answer = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    return answer.fields as Record<string, any>
  }
  const { deck, slides } = await call("createDeck({})")
  const { result } = await call(
    `
      const chart = insert({ kind: "block", block: "bar", parent: "${slides[0]}" })
      const [heading, plot] = get({ target: chart }).children
      const header = get({ target: heading }).children[0]
      const name = get({ target: plot }).children[0]
      update({ target: header, text: "**Sales by market**, €M" })
      update({ target: name, text: "Deutschland" })
      update({ target: chart, props: { rows: [["Germany", 500], ["France", 300]] } })
      ;[header, name, get({ target: plot }).children.length]
    `,
    deck,
  )
  const [header, name, count] = result as [string, string, number]
  const fold = decks.decks.get(deck as never)!
  expect(doom.propOf(fold.nodes.get(header as doom.NodeId), "text")?.chars).toBe("Sales by market, €M")
  expect(doom.propOf(fold.nodes.get(name as doom.NodeId), "text")?.chars).toBe("Deutschland")
  expect(count).toBe(7)
})
