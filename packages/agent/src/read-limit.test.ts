import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { sampleOf } from "@airdesign/taste/testing"
import { expect, it } from "vitest"

import { callTool } from "./call-tool.js"
import type { DeckHost } from "./deck-host.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { evalDeckId } from "./testing/score.js"

const kit = [
  "agenda",
  "kpi",
  "funnel",
  "timeline",
  "process-flow",
  "comparison",
  "ranking-table",
  "column-with-line",
  "quote-wall",
  "pyramid",
  "competitor-grid",
  "checklist",
  "headline-number",
  "history-timeline",
  "kpi-dashboard",
  "flowchart",
  "owners-table",
  "org-chart",
  "contact",
  "document-excerpt",
]
const start = doom.doomFromTree({ theme: testTheme, slides: [{ name: "Cover", children: [] }] }).doom
const decks = memoryDecks(() => start, new Map([[evalDeckId, start]]))
const host: DeckHost = { ...decks, measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }) }
let minted = 0
const session = { agent: "eval", mint: () => `call${String((minted += 1))}` }
const run = (script: string) => callTool("airdesign_execute", { deck: evalDeckId, script }, session, host)
const resultOf = async (script: string) => (await run(script)).fields.result

const blocks = Array.from({ length: 39 }, (_, at) => [kit[at % kit.length]!, sampleOf(kit[at % kit.length]!)])
const source = "Source: company filings, analyst interviews and our own survey of 400 buyers in 2026"
await run(
  `${JSON.stringify(blocks)}.forEach(([block, props], at) => {
    const s = insert({ kind: "slide" })
    insert({ parent: s, kind: "text", textStyle: "title", text: "Slide " + (at + 2) + ": " + block })
    insert({ kind: "block", block, parent: s, ...props })
    insert({ parent: s, kind: "shape", shape: "rect", text: ${JSON.stringify(source)}, box: { x: 80, y: 1000, w: 260, h: 30 } })
  })`,
)
const slides = doom.slidesOf(decks.decks.get(evalDeckId)!).map(({ id }) => id)

it("builds a 40-slide deck too large for one default page", async () => {
  expect(slides).toHaveLength(40)
  expect(await resultOf("get().next")).toEqual(expect.any(String))
})

async function paged(limit: string) {
  return (await resultOf(
    `const ids = []
    const sizes = []
    let page = {}
    do {
      page = get({ cursor: page.next, ${limit} })
      sizes.push(JSON.stringify(page).length)
      for (const line of page.layers.split("\\n")) ids.push(line.trim().replace(/^slide /, "").split(" ")[0])
    } while (page.next !== undefined)
    ;({ listed: ids.length, distinct: new Set(ids).size, sizes })`,
  )) as { readonly listed: number; readonly distinct: number; readonly sizes: readonly number[] }
}

const everyLayer = () => {
  const deck = decks.decks.get(evalDeckId)!
  return slides.length + slides.reduce((sum, id) => sum + doom.descendantsOf(deck, id).length, 0)
}

it("returns every layer exactly once when get pages through the deck with its defaults", async () => {
  const { listed, distinct, sizes } = await paged("")
  expect(sizes.length).toBeGreaterThan(5)
  expect(Math.max(...sizes)).toBeLessThanOrEqual(20_000)
  expect([listed, distinct]).toEqual([everyLayer(), everyLayer()])
})

it("reads every slide of the deck in one call when get asks for them", async () => {
  const answer = await run("get({ limit: 40 })")
  const read = answer.fields.result as { readonly next?: string; readonly layers: string }
  expect(String(answer.fields.note)).not.toContain("cut")
  expect(read.next).toBeUndefined()
  expect(JSON.stringify(read).length).toBeGreaterThan(20_000)
  for (const slide of slides) expect(read.layers).toContain(slide)
})

it("lists every finding of the deck in one call when findings asks for them", async () => {
  const first = (await resultOf("findings()")) as {
    readonly findings: readonly unknown[]
    readonly more: Readonly<Record<string, number>>
  }
  const rest = Object.values(first.more).reduce((sum, count) => sum + count, 0)
  expect(first.findings).toHaveLength(10)
  expect(rest).toBeGreaterThan(100)
  const all = (await resultOf("findings({ limit: 500 })")) as {
    readonly findings: readonly unknown[]
    readonly advisories?: readonly unknown[]
    readonly more?: unknown
  }
  expect(all.more).toBeUndefined()
  expect(all.findings.length + (all.advisories?.length ?? 0)).toBe(first.findings.length + rest)
})

it("refuses a limit past its ceiling and names the range", async () => {
  const answer = await run("findings({ limit: 501 })")
  expect(answer.ok).toBe(false)
  expect(String(answer.fields.note)).toContain("500")
})

it("fits a page read with limit in one result, however much of its text is escaped", async () => {
  const grown = await run(`get().slides.forEach((target) => update({ target, notes: '"quoted" '.repeat(800) }))`)
  expect(grown.ok, String(grown.fields.note)).toBe(true)
  const { listed, distinct, sizes } = await paged("limit: 200")
  expect(sizes.length).toBeGreaterThan(1)
  expect(Math.max(...sizes)).toBeLessThanOrEqual(400_000)
  expect([listed, distinct]).toEqual([everyLayer(), everyLayer()])
})
