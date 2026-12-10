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
    has: (name: string) => layers.has(name),
    plot: boxes.get(plot.id)!,
    at: (name: string): Box => boxes.get(layer(name).id)!,
    chars: (name: string) => doom.propOf(layer(name), "text")?.chars,
    opacity: (name: string) => doom.propOf(layer(name), "opacity"),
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
  "one share dwarfs the rest": {
    rows: [
      ["HelloFresh", 58],
      ["Marley Spoon", 14],
      ["Gousto", 13],
      ["Kochzauber", 9],
      ["Other", 6],
    ],
    focus: "HelloFresh",
    suffix: "%",
  },
  "a small bar in focus beside a giant": {
    rows: [
      ["Cloud", 940],
      ["On premises", 4],
      ["Edge", 1],
    ],
    focus: "Edge",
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
        const names = order.map(([name]) => name)
        expect(names.toSorted((a, b) => chart.at(`Name: ${a}`).y - chart.at(`Name: ${b}`).y)).toEqual(names)
        order.forEach(([name, value]) => {
          expect(chart.chars(`Name: ${name}`)).toBe(name)
          expect(chart.chars(`Value: ${name}`)).toBe(`${String(value)}${data.suffix ?? ""}`)
          expect(chart.at(`Bar: ${name}`).x).toBeCloseTo(right(zero))
          expect(chart.at(`Bar: ${name}`).w).toBeCloseTo((chart.at(`Bar: ${names[0]!}`).w * value) / order[0]![1])
          expect(chart.at(`Value: ${name}`).x).toBeCloseTo(right(chart.at(`Bar: ${name}`)))
          expect(right(chart.at(`Value: ${name}`))).toBeLessThanOrEqual(chart.plot.w + 1e-9)
          expect(chart.lit(`Bar: ${name}`), name).toBe(name === data.focus)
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
        const names = data.rows.map(([name]) => name)
        expect(names.toSorted((a, b) => chart.at(`Name: ${a}`).x - chart.at(`Name: ${b}`).x)).toEqual(names)
        const top = Math.max(...names.map((name) => chart.at(`Column: ${name}`).h))
        data.rows.forEach(([name, value]) => {
          expect(chart.chars(`Name: ${name}`)).toBe(name)
          expect(bottom(chart.at(`Column: ${name}`))).toBeCloseTo(zero.y)
          expect(chart.at(`Column: ${name}`).h).toBeCloseTo((top * value) / tallest)
          expect(bottom(chart.at(`Value: ${name}`))).toBeCloseTo(chart.at(`Column: ${name}`).y)
          expect(chart.lit(`Column: ${name}`), name).toBe(name === data.focus)
        })
      })
})

type Series = readonly (readonly [string, readonly (number | null)[]])[]

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

const lines: Readonly<
  Record<
    string,
    { readonly periods: readonly string[]; readonly series: Series; readonly focus: string; readonly marker: string }
  >
> = {
  sample: {
    periods: ["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8"],
    series: [
      ["Pilot stores", [3.1, 3.0, 3.2, 3.9, 4.2, 4.3, 4.4, 4.5]],
      ["Control stores", [3.0, 3.1, 3.1, 3.2, 3.3, 3.2, 3.3, 3.3]],
    ],
    focus: "Pilot stores",
    marker: "W4",
  },
  "10 weeks": {
    periods: ["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8", "W9", "W10"],
    series: [
      ["Test stores", [4.1, 4.0, 4.2, 4.1, 5.6, 6.0, 6.2, 6.1, 6.4, 6.5]],
      ["Control stores", [4.0, 4.1, 4.1, 4.0, 4.2, 4.1, 4.3, 4.2, 4.2, 4.3]],
    ],
    focus: "Test stores",
    marker: "W5",
  },
  "long labels": {
    periods: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug"],
    series: [
      ["Stores in the pilot region", [2.1, 2.0, 2.2, 3.4, 3.9, 4.1, 4.4, 4.6]],
      ["Matched control stores", [2.0, 2.1, 2.1, 2.2, 2.1, 2.3, 2.2, 2.4]],
      ["All other stores nationwide", [1.0, 1.1, 1.1, 1.2, 1.1, 1.2, 1.2, 1.3]],
    ],
    focus: "Stores in the pilot region",
    marker: "Apr",
  },
  "36 months with a gap": {
    periods: Array.from({ length: 36 }, (_, i) => `${months[i % 12]!} ${String(24 + Math.floor(i / 12))}`),
    series: [["Orders", Array.from({ length: 36 }, (_, i) => (i === 20 ? null : 40 + i * 2 + (i % 4)))]],
    focus: "",
    marker: "",
  },
}

describe("an agent places a line chart block", () => {
  for (const [variant, data] of Object.entries(lines))
    for (const { id } of styles)
      it(`${variant}, ${id}: no problems, every line named at its end level with its last value`, async () => {
        const chart = await placed(id, "line", data)
        expect(chart.problems).toEqual([])
        const area = chart.at(`Series: ${data.series[0]![0]}`)
        data.series.forEach(([name]) => {
          expect(chart.at(`Series: ${name}`)).toEqual(area)
          expect(chart.chars(`Label: ${name}`)).toContain(name)
          expect(chart.at(`Label: ${name}`).x).toBeCloseTo(right(area))
          expect(chart.opacity(`Series: ${name}`), name).toBe(
            data.focus === "" || name === data.focus ? undefined : 0.4,
          )
        })
        expect(chart.chars(`Period: ${data.periods[0]!}`)).toBe(data.periods[0])
        expect(chart.chars(`Period: ${data.periods.at(-1)!}`)).toBe(data.periods.at(-1))
        expect(chart.at(`Period: ${data.periods[0]!}`).x).toBeLessThan(chart.at(`Period: ${data.periods.at(-1)!}`).x)
      })
})

const stacks: Readonly<
  Record<string, { readonly periods: readonly string[]; readonly parts: Series; readonly focus: string }>
> = {
  sample: {
    periods: ["2022", "2023", "2024", "2025", "2026E"],
    parts: [
      ["Cloud", [12, 21, 33, 46, 60]],
      ["Licences", [41, 39, 36, 32, 29]],
      ["Services", [18, 19, 20, 21, 22]],
      ["Support", [9, 10, 10, 11, 11]],
    ],
    focus: "Cloud",
  },
  "3 periods": {
    periods: ["2024", "2025", "2026E"],
    parts: [
      ["Retail", [120, 131, 140]],
      ["Online", [40, 66, 95]],
      ["Wholesale", [80, 74, 70]],
    ],
    focus: "Online",
  },
  "10 periods, five parts": {
    periods: ["2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026E"],
    parts: [
      ["Cloud", [4, 7, 11, 16, 22, 29, 37, 46, 56, 67]],
      ["Licences", [40, 41, 41, 40, 38, 36, 33, 30, 27, 24]],
      ["Services", [12, 13, 14, 15, 16, 17, 18, 19, 20, 21]],
      ["Support", [8, 8, 9, 9, 9, 10, 10, 11, 11, 11]],
      ["Other", [20, 18, 16, 14, 12, 10, 9, 8, 7, 6]],
    ],
    focus: "Cloud",
  },
  "long labels": {
    periods: ["2023", "2024", "2025", "2026E"],
    parts: [
      ["Managed cloud services", [30, 42, 55, 70]],
      ["On-premise licences", [60, 54, 47, 40]],
      ["Professional services", [25, 26, 27, 28]],
    ],
    focus: "Managed cloud services",
  },
}

describe("an agent places a stacked column chart block", () => {
  for (const [variant, data] of Object.entries(stacks))
    for (const { id } of styles)
      it(`${variant}, ${id}: no problems, the focus on the zero line, each stack as tall as its total`, async () => {
        const chart = await placed(id, "stacked-column", data)
        expect(chart.problems).toEqual([])
        const zero = chart.at("Zero line")
        const stack = data.parts.toSorted(([a], [b]) => Number(b === data.focus) - Number(a === data.focus))
        const [base] = stack[0]!
        const [top] = stack.at(-1)!
        const scale = chart.at(`Segment: ${base} in ${data.periods[0]!}`).h / stack[0]![1][0]!
        expect(data.periods.toSorted((a, b) => chart.at(`Name: ${a}`).x - chart.at(`Name: ${b}`).x)).toEqual(
          data.periods,
        )
        data.periods.forEach((period, i) => {
          const total = stack.reduce((sum, [, values]) => sum + values[i]!, 0)
          expect(chart.chars(`Name: ${period}`)).toBe(period)
          expect(chart.chars(`Total: ${period}`)).toBe(String(total))
          expect(bottom(chart.at(`Segment: ${base} in ${period}`))).toBeCloseTo(zero.y)
          expect(zero.y - chart.at(`Segment: ${top} in ${period}`).y).toBeCloseTo(total * scale)
          expect(chart.lit(`Segment: ${base} in ${period}`)).toBe(true)
        })
        stack.forEach(([name]) => expect(chart.chars(`Part: ${name}`)).toBe(name))
      })
})

const walks: Readonly<
  Record<
    string,
    {
      readonly start: readonly [string, number]
      readonly steps: readonly (readonly [string, number])[]
      readonly end: string
    }
  >
> = {
  sample: {
    start: ["Dec 25", 86],
    steps: [
      ["Jan", -12],
      ["Feb", 8],
      ["Mar", 15],
      ["Apr", -6],
      ["May", -18],
      ["Jun", 4],
      ["Jul", -22],
      ["Aug", -9],
      ["Sep", 6],
    ],
    end: "Sep 26",
  },
  "3 steps": {
    start: ["FY25", 200],
    steps: [
      ["Price", 30],
      ["Costs", -45],
      ["Volume", 12],
    ],
    end: "FY26",
  },
  "10 steps": {
    start: ["FY25", 412],
    steps: [
      ["Volume", 64],
      ["Price", 38],
      ["Mix", -12],
      ["Inputs", -71],
      ["Labour", -24],
      ["Freight", 9],
      ["Savings", 45],
      ["FX", -9],
      ["Other", 6],
      ["Tax", -18],
    ],
    end: "FY26",
  },
  "long labels": {
    start: ["Operating profit FY25", 412],
    steps: [
      ["Higher volume in retail", 64],
      ["Raw material inflation", -71],
      ["Productivity programme", 45],
    ],
    end: "Operating profit FY26",
  },
  "below zero": {
    start: ["FY25", 40],
    steps: [
      ["Write-down", -90],
      ["Recovery", 25],
    ],
    end: "FY26",
  },
}

describe("an agent places a waterfall chart block", () => {
  for (const [variant, data] of Object.entries(walks))
    for (const { id } of styles)
      it(`${variant}, ${id}: no problems, each step floating at the running total, the end its sum`, async () => {
        const chart = await placed(id, "waterfall", data)
        expect(chart.problems).toEqual([])
        const zero = chart.at("Zero line").y
        const [firstStep, firstValue] = data.steps[0]!
        const scale = chart.at(`Bar: ${firstStep}`).h / Math.abs(firstValue)
        const base = data.start[1] - (zero - chart.at(`Bar: ${data.start[0]}`).y) / scale
        expect(chart.has(`Axis break: ${data.start[0]}`)).toBe(Math.abs(base) > 1e-6)
        const names = [data.start[0], ...data.steps.map(([name]) => name), data.end]
        expect(names.toSorted((a, b) => chart.at(`Name: ${a}`).x - chart.at(`Name: ${b}`).x)).toEqual(names)
        let level = data.start[1]
        data.steps.forEach(([name, value]) => {
          const bar = chart.at(`Bar: ${name}`)
          expect(chart.chars(`Name: ${name}`)).toBe(name)
          expect(bar.h).toBeCloseTo(Math.abs(value) * scale)
          expect(Math.max(zero - bar.y, zero - bottom(bar))).toBeCloseTo(
            (Math.max(level, level + value) - base) * scale,
          )
          level += value
        })
        expect(chart.chars(`Value: ${data.end}`)).toBe(String(level).replace("-", "−"))
        expect(chart.at(`Bar: ${data.end}`).h).toBeCloseTo(Math.abs(level - base) * scale)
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
