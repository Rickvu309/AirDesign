import * as doom from "@airdesign/doom"
import { styles } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

type Said = { readonly code: string; readonly note: string; readonly node?: string }
type Answer = { readonly ok: boolean; readonly problems?: readonly Said[]; readonly result?: unknown }

const theme = styles.find((style) => style.id === "consulting")!.theme

const blank = () => doom.doomFromTree({ theme, slides: [{ children: [] }] }).doom

function agent(initial: ReadonlyMap<string, doom.Doom> = new Map()) {
  const host: DeckHost = {
    ...memoryDecks(blank, initial),
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
  }
  let calls = 0
  const session: Session = { agent: "quarter", mint: () => `m${String(calls)}` }
  return async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const answer = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return answer.fields as Answer & { readonly deck?: string }
  }
}

type Run = ReturnType<typeof agent>
const advice = async (run: Run, deck?: string) =>
  ((await run("findings()", deck)).result as { readonly advisories?: readonly Said[] }).advisories ?? []

const titled = (words: string) => `const s = get().slides[0]
insert({ parent: s, kind: "text", textStyle: "title", text: ${JSON.stringify(words)}, box: { x: 120, y: 80, w: 1680, h: 70 } })
insert({ parent: s, kind: "text", textStyle: "caption", text: "Source: company filings", box: { x: 120, y: 990, w: 1680, h: 32 } })
`

const body = "box: { x: 120, y: 280, w: 1680, h: 680 }"
const years = (count: number) =>
  JSON.stringify(Array.from({ length: count }, (_, at) => [String(2007 + at), 1450 + at * 160]))
const column = (count: number) =>
  `insert({ kind: "block", block: "column", parent: s, ${body}, title: "", subtitle: "Cloud spend per employee, US$", rows: ${years(count)} })`

const claim = "Cloud spend per employee rose 38% in 2025"

const of = (problems: readonly Said[] = [], code: string) => problems.filter((each) => each.code === code)

function followed(note: string): string {
  const resized = note.match(/set the box of .*?\(([^()]+)\) to (\{ x: \d+, y: \d+, w: \d+, h: \d+ \})/)
  const insert = note.match(/add (insert\(\{.*\}\))\.$/)
  if (insert === null) throw new Error(`no insert call in: ${note}`)
  const words = insert[1]!.replace(/words: "[^"]*"/, 'words: "more cloud spend per employee than in 2024"')
  return `${resized === null ? "" : `update({ target: "${resized[1]!}", box: ${resized[2]!} })\n`}${words}`
}

const exhibits = [
  { name: "a column chart of 6 years", build: column(6) },
  { name: "a column chart of 12 years", build: column(12) },
  { name: "a column chart of 18 years", build: column(18) },
  { name: "a column chart of 20 years", build: column(20) },
  {
    name: "a stacked column chart",
    build: `insert({ kind: "block", block: "stacked-column", parent: s, ${body}, title: "" })`,
  },
  { name: "a line chart", build: `insert({ kind: "block", block: "line", parent: s, ${body}, title: "" })` },
  { name: "a waterfall", build: `insert({ kind: "block", block: "waterfall", parent: s, ${body}, title: "" })` },
  { name: "a table", build: `insert({ kind: "block", block: "table", parent: s, ${body} })` },
]

describe("a title's figure that nothing shows large is named as advice, never as a problem, and its fix clears it", () => {
  it.each(exhibits)("$name", async ({ build }) => {
    const run = agent()
    const { deck } = await run("createDeck()")
    const made = await run(`${titled(claim)}${build}`, deck)
    expect(made.ok, JSON.stringify(made)).toBe(true)
    expect(of(made.problems, "title-number")).toEqual([])
    const [named] = of(await advice(run, deck), "title-number")
    expect(named?.note, JSON.stringify(made.problems)).toMatch(
      /the title claims "38%" and nothing on the slide shows it large/,
    )
    const fixed = await run(followed(named!.note), deck)
    expect(fixed.ok, JSON.stringify(fixed)).toBe(true)
    expect(fixed.problems ?? [], JSON.stringify(fixed.problems)).toEqual([])
    expect(of(await advice(run, deck), "title-number")).toEqual([])
  })

  it("gives a 20-year column chart the width its labels need and the panel the rest", async () => {
    const run = agent()
    const { deck } = await run("createDeck()")
    const made = await run(`${titled(claim)}${column(20)}`, deck)
    expect(made.ok).toBe(true)
    const note = of(await advice(run, deck), "title-number")[0]!.note
    const [chart, panel] = [...note.matchAll(/w: (\d+)/g)].map(([, w]) => Number(w))
    expect(chart).toBeGreaterThan(1232)
    expect(chart! + 48 + panel!).toBe(1680)
  })

  it("asks for a hand-drawn chart to be fitted beside the panel, and names the figure a word claims", async () => {
    const run = agent()
    const { deck } = await run("createDeck()")
    const bars = [0, 1, 2, 3, 4, 5]
      .map(
        (
          at,
        ) => `insert({ parent: s, kind: "shape", fill: "accent1", box: { x: ${String(140 + at * 280)}, y: ${String(700 - at * 60)}, w: 200, h: ${String(200 + at * 60)} } })
insert({ parent: s, kind: "text", textStyle: "label", text: "${String(41 + at * 9)}", box: { x: ${String(140 + at * 280)}, y: ${String(660 - at * 60)}, w: 200, h: 32 } })`,
      )
      .join("\n")
    const made = await run(`${titled("Automated warehouses ship twice as many orders per worker")}${bars}`, deck)
    const note = of(await advice(run, deck), "title-number")[0]?.note ?? ""
    expect(note, JSON.stringify(made.problems)).toMatch(/the title claims "twice" .* fit its layers from \{ x: 140/)
    expect(note).toMatch(/value: "2x"/)
  })
})

describe("the title-number finding stays quiet where the figure needs no panel", () => {
  const quiet = [
    { name: "a title with no number", script: `${titled("Cloud spend per employee rose every year")}${column(6)}` },
    {
      name: "a title whose only number is a year",
      script: `${titled("Luxury markets 2025: stable on the surface")}${column(6)}`,
    },
    {
      name: "a title over no exhibit",
      script: `${titled(claim)}insert({ parent: s, kind: "text", textStyle: "body", text: "Spend grew in every team as more work moved to the cloud", box: { x: 120, y: 280, w: 1680, h: 120 } })`,
    },
    {
      name: "a figure already large beside the chart",
      script: `${titled(claim)}insert({ kind: "block", block: "column", parent: s, box: { x: 120, y: 280, w: 1088, h: 680 }, title: "", rows: ${years(6)} })
insert({ parent: s, kind: "text", textStyle: "bigNumber", text: "+38%", box: { x: 1256, y: 280, w: 544, h: 120 } })`,
    },
    {
      name: "two charts side by side, which one panel cannot sit beside",
      script: `${titled(claim)}insert({ kind: "block", block: "column", parent: s, box: { x: 120, y: 280, w: 816, h: 680 }, title: "", rows: ${years(6)} })
insert({ kind: "block", block: "line", parent: s, box: { x: 984, y: 280, w: 816, h: 680 }, title: "" })`,
    },
    {
      name: "a chart that cannot narrow enough to leave the panel its column",
      script: `${titled(claim)}insert({ kind: "block", block: "calendar-heat-map", parent: s, ${body} })`,
    },
    {
      name: "a headline number already beside the chart",
      script: `${titled(claim)}insert({ kind: "block", block: "column", parent: s, box: { x: 120, y: 280, w: 1088, h: 680 }, title: "", rows: ${years(6)} })
insert({ kind: "block", block: "headline-number", parent: s, box: { x: 1256, y: 280, w: 544, h: 680 }, value: "38%", words: "more cloud spend per employee than in 2024" })`,
    },
  ]
  it.each(quiet)("$name", async ({ script }) => {
    const run = agent()
    const { deck } = await run("createDeck()")
    const made = await run(script, deck)
    expect(made.ok, JSON.stringify(made)).toBe(true)
    expect(of(await advice(run, deck), "title-number"), JSON.stringify(made.problems)).toEqual([])
    expect(of(made.problems, "panel-number"), JSON.stringify(made.problems)).toEqual([])
  })

  it("stays quiet on a slide a person made", async () => {
    const tab = crypto.randomUUID().replaceAll("-", "").slice(0, 10)
    const start = doom.doomFromTree({ theme, slides: [{ children: [] }] })
    const slide = start.slides[0]!
    const person = doom.applyEdit(start.doom, {
      once: "person",
      author: { kind: "person", id: tab },
      rev: doom.rev(start.doom.rev + 1),
      writes: [
        { node: doom.nodeId(`${tab}:1`), prop: "type", value: "shape" },
        { node: doom.nodeId(`${tab}:1`), prop: "parent", value: { id: slide, at: doom.orderKeyBetween(null, null) } },
        {
          node: doom.nodeId(`${tab}:1`),
          prop: "box",
          value: { x: 1300, y: 300, w: 20, h: 20, rotation: 0, flipH: false, flipV: false },
        },
      ],
    } as never) as doom.Doom
    const run = agent(new Map([["deck", person]]))
    const made = await run(`${titled(claim)}${column(6)}`, "deck")
    expect(made.ok, JSON.stringify(made)).toBe(true)
    expect(of(await advice(run, "deck"), "title-number"), JSON.stringify(made.problems)).toEqual([])
  })
})

describe("a headline number must say the title's figure in the exhibit's rounding", () => {
  const panel = (value: string) =>
    `insert({ kind: "block", block: "headline-number", parent: s, box: { x: 1256, y: 280, w: 544, h: 680 }, value: "${value}", words: "of middle-market buyouts were financed by direct lenders" })`
  const lending = (top: number) =>
    `insert({ kind: "block", block: "column", parent: s, box: { x: 120, y: 280, w: 1088, h: 680 }, title: "", suffix: "%", rows: [["2021", 71], ["2022", 80], ["2023", 84], ["2024", ${String(top)}]] })`
  const said = "Direct lenders provided 90% of middle-market buyout financing in 2024"

  it("names a panel figure one rounding step from the chart's own label", async () => {
    const run = agent()
    const { deck } = await run("createDeck()")
    const made = await run(`${titled(said)}${lending(89)}\n${panel("90%")}`, deck)
    expect(of(made.problems, "panel-number")[0]?.note, JSON.stringify(made.problems)).toMatch(
      /says "90%" and the exhibit beside it says "89%"; the title, the headline number and the exhibit must give one figure/,
    )
  })

  it("names a panel figure the title does not claim", async () => {
    const run = agent()
    const { deck } = await run("createDeck()")
    const made = await run(`${titled(said)}${lending(90)}\n${panel("84%")}`, deck)
    expect(of(made.problems, "panel-number")[0]?.note, JSON.stringify(made.problems)).toMatch(
      /says "84%" and the title claims no such figure/,
    )
  })

  it("stays quiet on a panel that rounds the chart's label, and on a label the panel rounds", async () => {
    const prices = (panelled: string) =>
      `${titled("Food prices rose 12% in 2025, faster than wages")}insert({ kind: "block", block: "column", parent: s, box: { x: 120, y: 280, w: 1088, h: 680 }, title: "", suffix: "%", rows: [["Food", 12.1], ["Rents", 6.8], ["Wages", 4.0]] })\n${panel(panelled)}`
    for (const value of ["12%", "12.1%"]) {
      const run = agent()
      const { deck } = await run("createDeck()")
      const made = await run(prices(value), deck)
      expect(of(made.problems, "panel-number"), `${value}: ${JSON.stringify(made.problems)}`).toEqual([])
    }
  })

  it("stays quiet on a figure worked out from the data and on one the chart shows", async () => {
    const run = agent()
    const { deck } = await run("createDeck()")
    const derived = await run(`${titled(claim)}${column(6)}\n${panel("38%")}`, deck)
    expect(of(derived.problems, "panel-number"), JSON.stringify(derived.problems)).toEqual([])
    const shown = await run(`${titled(said)}${lending(90)}\n${panel("90%")}`, (await run("createDeck()")).deck)
    expect(of(shown.problems, "panel-number"), JSON.stringify(shown.problems)).toEqual([])
  })
})
