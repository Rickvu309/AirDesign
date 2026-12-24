import * as doom from "@airdesign/doom"
import { guide, styles } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

type Said = { readonly code: string; readonly note: string }
type Found = { readonly clean: boolean; readonly findings: readonly Said[]; readonly advisories?: readonly Said[] }
type Answer = { readonly ok: boolean; readonly problems?: readonly Said[]; readonly result?: unknown }

const theme = styles.find((style) => style.id === "consulting")!.theme

function agent() {
  const host: DeckHost = {
    ...memoryDecks(() => doom.doomFromTree({ theme, slides: [{ children: [] }] }).doom),
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
  }
  let calls = 0
  const session: Session = { agent: "editor", mint: () => `m${String(calls)}` }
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

async function built(script: string) {
  const run = agent()
  const { deck } = await run("createDeck()")
  const made = await run(`const s = get().slides[0]\n${script}`, deck)
  const found = (await run("findings()", deck)).result as Found
  return { made, found, codes: (found.advisories ?? []).map(({ code }) => code) }
}

const editorial = [
  {
    name: "a cover of one line in a wide field of space",
    script: `insert({ parent: s, kind: "text", textStyle: "title", text: "Quiet growth", box: { x: 120, y: 120, w: 900, h: 90 } })`,
  },
  {
    name: "one small mark at the top of the body, the rest left open",
    script: `insert({ parent: s, kind: "text", textStyle: "title", text: "Revenue grew twelve percent in three years", box: { x: 120, y: 80, w: 1680, h: 70 } })
insert({ parent: s, kind: "shape", fill: "accent1", box: { x: 120, y: 280, w: 96, h: 96 } })
insert({ parent: s, kind: "text", textStyle: "caption", text: "Source: company filings", box: { x: 120, y: 990, w: 1680, h: 32 } })`,
    advised: "empty-band",
  },
  {
    name: "an 18 px eyebrow and caption around a large statement",
    script: `insert({ parent: s, kind: "text", textStyle: "label", size: 18, text: "Annual review", box: { x: 120, y: 240, w: 600, h: 30 } })
insert({ parent: s, kind: "text", textStyle: "title", size: 96, text: "We kept every client", box: { x: 120, y: 300, w: 1680, h: 400 } })
insert({ parent: s, kind: "text", textStyle: "caption", size: 18, text: "Twelve accounts renewed for a second year", box: { x: 120, y: 760, w: 1680, h: 30 } })`,
  },
  {
    name: "an icon chosen for a style that uses none",
    script: `insert({ parent: s, kind: "icon", icon: "star", box: { x: 120, y: 280, w: 96, h: 96 } })`,
    advised: "icon-off-style",
  },
  {
    name: "a narrow card whose words break before their last one",
    script: `insert({ parent: s, kind: "shape", name: "Card", fill: "background2", text: "Revenue grew twelve percent across every region this year while costs fell sharply", box: { x: 120, y: 300, w: 300, h: 400 } })`,
    advised: "lone-word",
  },
  {
    name: "an em dash in the agent's own words",
    script: `insert({ parent: s, kind: "text", textStyle: "body", text: "Up — then down", box: { x: 160, y: 300, w: 900, h: 100 } })`,
    advised: "em-dash",
  },
  {
    name: "a middle dot between two labels",
    script: `insert({ parent: s, kind: "text", textStyle: "body", text: "Cost · Speed", box: { x: 160, y: 300, w: 900, h: 100 } })`,
    advised: "middle-dot",
  },
  {
    name: "a coloured bar along a card's top edge",
    script: `const card = insert({ parent: s, kind: "frame", name: "Card", box: { x: 160, y: 300, w: 600, h: 240 }, fill: "background2" })
insert({ parent: card, kind: "shape", name: "Top bar", box: { x: 0, y: 0, w: 600, h: 4 }, fill: "accent1" })
insert({ parent: card, kind: "text", name: "Figure", text: "Revenue grew 12%", box: { x: 24, y: 32, w: 500, h: 60 } })`,
    advised: "accent-bar",
  },
]

describe("an editorial choice is advice, never a blocking problem", () => {
  it.each(editorial)("$name", async ({ script, advised }) => {
    const { made, found, codes } = await built(script)
    expect(made.ok, JSON.stringify(made)).toBe(true)
    expect(made.problems ?? [], JSON.stringify(made.problems)).toEqual([])
    expect(found.findings, JSON.stringify(found)).toEqual([])
    expect(found.clean, JSON.stringify(found)).toBe(true)
    if (advised !== undefined) expect(codes, JSON.stringify(found)).toContain(advised)
  })
})

describe("a physical fault still blocks", () => {
  it.each([
    [
      "small-text",
      `insert({ parent: s, kind: "text", textStyle: "label", size: 12, text: "FY2024 actuals", box: { x: 120, y: 900, w: 400, h: 30 } })`,
    ],
    [
      "overflow",
      `insert({ parent: s, kind: "shape", text: "Revenue grew twelve percent across every region this year while costs fell", box: { x: 160, y: 300, w: 300, h: 60 } })`,
    ],
  ])("%s", async (code, script) => {
    const { made, found } = await built(script)
    expect(
      (made.problems ?? []).map((each) => each.code),
      JSON.stringify(made),
    ).toContain(code)
    expect(found.clean).toBe(false)
  })
})

describe("advice from a theme edit and a crowded slide stays out of problems", () => {
  it("names a font pair as advice, never in the edit's answer", async () => {
    const { made, codes } = await built(`variables({ fonts: { heading: "Montserrat", body: "Lato" } })`)
    expect(made.ok, JSON.stringify(made)).toBe(true)
    expect(made.problems ?? [], JSON.stringify(made.problems)).toEqual([])
    expect(codes).toContain("font-pair")
  })

  it("shares ten entries between faults and advice, faults first, and counts the rest by code", async () => {
    const cards = Array.from(
      { length: 15 },
      (_, at) =>
        `insert({ parent: s, kind: "shape", fill: "background2", text: "Revenue grew twelve percent across every region this year while costs fell sharply", box: { x: ${String(120 + (at % 5) * 330)}, y: ${String(100 + Math.floor(at / 5) * 320)}, w: 300, h: 300 } })`,
    ).join("\n")
    const off = Array.from(
      { length: 3 },
      (_, at) =>
        `insert({ parent: s, kind: "shape", fill: "accent1", box: { x: 1880, y: ${String(100 + at * 60)}, w: 200, h: 40 } })`,
    ).join("\n")
    const { made, found } = await built(`${cards}\n${off}`)
    const shown = [...found.findings, ...(found.advisories ?? [])]
    expect(shown.length, JSON.stringify(found)).toBe(10)
    expect(found.findings.map(({ code }) => code)).toContain("off-slide")
    expect(found.advisories?.length ?? 0).toBeLessThan(10)
    const more = (found as Found & { readonly more?: Readonly<Record<string, number>> }).more ?? {}
    expect(more["lone-word"] ?? 0, JSON.stringify(found)).toBeGreaterThan(0)
    expect((made.problems ?? []).map(({ code }) => code)).not.toContain("lone-word")
  })
})

describe("a judgement on colour or on how a drawing is built is advice", () => {
  it("leaves a blank deck clean when its point colour sits near the loss colour", async () => {
    const run = agent()
    const { deck } = await run("createDeck()")
    const made = await run("variables({ colors: { accent1: variables({}).colors.negative } })", deck)
    expect(made.problems ?? [], JSON.stringify(made)).toEqual([])
    const found = (await run("findings()", deck)).result as Found
    expect(found.findings, JSON.stringify(found)).toEqual([])
    expect(found.clean).toBe(true)
    expect((found.advisories ?? []).map(({ code }) => code)).toEqual(["brand-hue"])
  })

  it("leaves three correctly stacked boxes clean, with figure-slabs as advice", async () => {
    const parts = [
      { name: "Bottom", kind: "box", tone: "structure", at: [0, 0, 0], size: [60, 60, 20] },
      { name: "Middle", kind: "box", tone: "lit", at: [10, 10, 20], size: [40, 40, 20] },
      { name: "Top", kind: "box", tone: "structure", at: [20, 20, 40], size: [20, 20, 20] },
    ]
    const { made, found, codes } = await built(
      `insert({ parent: s, kind: "block", block: "figure", box: { x: 120, y: 120, w: 1680, h: 840 }, title: "", subtitle: "", parts: ${JSON.stringify(parts)} })`,
    )
    expect(made.ok, JSON.stringify(made)).toBe(true)
    expect(made.problems ?? [], JSON.stringify(made.problems)).toEqual([])
    expect(found.findings, JSON.stringify(found)).toEqual([])
    expect(found.clean).toBe(true)
    expect(codes).toContain("figure-slabs")
  })
})

describe("the last check reads past the first ten faults", () => {
  it("counts an eleventh placeholder in more, and the guides read findings again until clean", async () => {
    const holders = Array.from(
      { length: 11 },
      (_, at) =>
        `insert({ parent: s, kind: "text", textStyle: "body", text: "Lorem ipsum dolor", box: { x: 120, y: ${String(80 + at * 80)}, w: 900, h: 60 } })`,
    ).join("\n")
    const { found } = await built(holders)
    const more = (found as Found & { readonly more?: Readonly<Record<string, number>> }).more ?? {}
    expect(found.findings.length, JSON.stringify(found)).toBe(10)
    expect(more["placeholder"], JSON.stringify(found)).toBe(1)
    expect(guide("new-deck", "deck")?.markdown).toMatch(/read `findings\(\)` again, until `clean` is true/)
    expect(guide("final-check", "deck")?.markdown).toMatch(
      /read `findings\(\{ targets \}\)` again on what you made, the slides you built or the layers you changed on a slide you edited, until `clean` is true/,
    )
  })
})

describe("a block's taste note is advice, and the block draws", () => {
  const seven = [
    ["Cloud", 40],
    ["Licences", 16],
    ["Services", 12],
    ["Support", 10],
    ["Training", 9],
    ["Hardware", 8],
    ["Other", 5],
  ]

  it("lands a seven-part pie and a six-figure strip, and names each block and field in findings", async () => {
    const figures = Array.from({ length: 6 }, (_, at) => ({
      figure: `${String(at + 2)}%`,
      label: `Region ${String(at + 1)}`,
    }))
    const { made, found } =
      await built(`insert({ parent: s, kind: "block", block: "pie", parts: ${JSON.stringify(seven)} })
insert({ parent: s, kind: "block", block: "stat-strip", figures: ${JSON.stringify(figures)}, box: { x: 120, y: 900, w: 1680, h: 120 } })`)
    expect(made.ok, JSON.stringify(made)).toBe(true)
    expect(made.problems ?? [], JSON.stringify(made.problems)).toEqual([])
    const notes = (found.advisories ?? []).filter(({ code }) => code === "block-count").map(({ note }) => note)
    expect(notes, JSON.stringify(found)).toEqual([
      expect.stringContaining("pie parts: 7 parts are more than the 5 a pie reads well with"),
      expect.stringContaining("stat-strip figures: 6 figures are more than the 5 a strip reads well with"),
    ])
  })

  it("answers the same note when a block is drawn apart", async () => {
    const run = agent()
    const { deck } = await run("createDeck()")
    const apart = (await run(`findings({ kind: "block", block: "pie", parts: ${JSON.stringify(seven)} })`, deck))
      .result as Found
    expect(
      apart.advisories?.map(({ code }) => code),
      JSON.stringify(apart),
    ).toContain("block-count")
  })
})
