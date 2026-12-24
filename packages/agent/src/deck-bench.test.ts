import { storedPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { newDeckTheme } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import {
  armReport,
  benchDeck as benchWith,
  compareArms,
  deckBriefs,
  physicsCodes,
  splitDefects,
  type DeckScore,
} from "./testing/evals.js"

const benchDeck = (deck: doom.Doom, options: Partial<Parameters<typeof benchWith>[1]> = {}) =>
  benchWith(deck, { measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }), ...options })

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const words = (markdown: string, style: doom.TextStyleName = "body") => doom.textFromMarkdown(markdown, style)
const shape = (name: string, at: ReturnType<typeof box>, text?: string, style?: doom.TextStyleName) => ({
  type: "shape" as const,
  name,
  props: { box: at, ...(text === undefined ? {} : { text: words(text, style) }) },
})
const titled = (title: string) => ({
  type: "shape" as const,
  name: `${title} title`,
  props: { role: "title" as const, box: box(80, 60, 1760, 90), text: words(title, "title") },
})

const varied = () =>
  doom.doomFromTree({
    theme: testTheme,
    name: "Docklight",
    slides: [
      { name: "Cover", children: [shape("Cover", box(160, 380, 1600, 200), "Docklight", "title")] },
      {
        name: "Problem",
        children: [titled("Trucks wait"), shape("Wait", box(80, 240, 900, 400), "2.4 hours", "bigNumber")],
      },
      {
        name: "Traction",
        children: [
          titled("Traction"),
          shape("Left", box(80, 240, 800, 300), "14 warehouses"),
          shape("Right", box(1040, 240, 800, 300), "$1,800 a month"),
        ],
      },
    ],
  }).doom

const broken = () =>
  doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        name: "Crowded",
        children: [
          titled("Crowded"),
          {
            type: "shape" as const,
            name: "Spill",
            props: {
              box: box(160, 300, 200, 40),
              text: {
                ...words("Revenue grew twelve percent across every region this year while costs fell sharply"),
                resize: "fixed" as const,
              },
            },
          },
          shape("Gone", box(1800, 900, 600, 400), "Past the edge"),
        ],
      },
    ],
  }).doom

const repeated = () =>
  doom.doomFromTree({
    theme: testTheme,
    slides: ["One", "Two", "Three"].map((name) => ({
      name,
      children: [titled(name), shape(`${name} body`, box(80, 200, 1760, 600), `- ${name} point`)],
    })),
  }).doom

describe("deck briefs", () => {
  it("covers nine distinct archetypes with audiences, ranges, facts and criteria", () => {
    expect(deckBriefs).toHaveLength(9)
    expect(new Set(deckBriefs.map(({ id }) => id)).size).toBe(9)
    expect(new Set(deckBriefs.map(({ archetype }) => archetype)).size).toBe(9)
    for (const brief of deckBriefs) {
      expect(brief.audience.length).toBeGreaterThan(0)
      expect(brief.slides.min).toBeGreaterThan(0)
      expect(brief.slides.max).toBeGreaterThanOrEqual(brief.slides.min)
      expect(brief.criteria.length).toBeGreaterThan(0)
      for (const fact of brief.facts) expect(brief.prompt).toContain(fact)
    }
  })

  it("gives the redesign brief a deck to start from that holds its facts", async () => {
    const redesign = deckBriefs.find(({ id }) => id === "deck-redesign")!
    const score = await benchDeck(redesign.start!(), { brief: redesign })
    expect(score.brief).toEqual({ slides: true, facts: 1, missing: [] })
  })
})

const one = (children: readonly unknown[]) =>
  doom.doomFromTree({ theme: testTheme, slides: [{ children: children as never }] }).doom

const fixed = (name: string, at: ReturnType<typeof box>, text: string) => ({
  type: "shape" as const,
  name,
  props: { box: at, text: { ...words(text), resize: "fixed" as const } },
})

describe("brief facts", () => {
  it("rejects facts inside decimals and grouped numbers", async () => {
    const brief = { ...deckBriefs[0]!, facts: ["17%", "120"], slides: { min: 1, max: 1 } }
    const deck = one([shape("Numbers", box(80, 80, 1200, 100), "0.17% of 120,000 trucks")])
    expect((await benchDeck(deck, { brief })).brief?.missing).toEqual(["17%", "120"])
  })

  it("gives no credit to text nobody can see", async () => {
    const brief = { ...deckBriefs[0]!, facts: ["$3M"], slides: { min: 1, max: 1 } }
    const faded = {
      type: "shape" as const,
      name: "Faded",
      props: { box: box(80, 80, 800, 100), opacity: 0, text: words("$3M") },
    }
    expect((await benchDeck(one([faded]), { brief })).brief?.missing).toEqual(["$3M"])
  })

  it("credits whole visible facts only", async () => {
    const brief = { ...deckBriefs[0]!, facts: ["120", "$3M", "14 warehouses"], slides: { min: 1, max: 1 } }
    const deck = doom.doomFromTree({
      theme: testTheme,
      slides: [
        {
          children: [
            shape("Count", box(80, 80, 800, 100), "1200 warehouses for $3MB"),
            {
              type: "frame" as const,
              name: "Hidden",
              props: { box: box(80, 300, 800, 100), hidden: true },
              children: [shape("Inside", box(0, 0, 800, 100), "14 warehouses")],
            },
          ],
        },
      ],
    }).doom
    expect((await benchDeck(deck, { brief })).brief).toEqual({
      slides: true,
      facts: 0,
      missing: ["120", "$3M", "14 warehouses"],
    })
  })
})

describe("physics and advisory", () => {
  it("separates physics codes from taste findings", () => {
    const split = splitDefects({ overflow: 2, overlap: 1, placeholder: 1, "lone-word": 3, "accent-bar": 1 })
    expect(split).toEqual({
      checked: true,
      physics: { overflow: 2, overlap: 1, placeholder: 1 },
      advisory: { "lone-word": 3, "accent-bar": 1 },
      hard: 4,
      soft: 4,
    })
  })

  it("names every hard code the brief asks for", () => {
    for (const code of [
      "overflow",
      "overlap",
      "off-slide",
      "low-contrast",
      "missing-image",
      "low-resolution",
      "broken-word",
      "placeholder",
      "line-crossing",
    ])
      expect(physicsCodes.has(code)).toBe(true)
    expect(physicsCodes.has("lone-word")).toBe(false)
  })

  it(
    "finds overflow and off-slide in a broken deck and none in a clean one",
    { timeout: scriptLimits.ms * 4 },
    async () => {
      const bad = await benchDeck(broken())
      expect(bad.defects.checked).toBe(true)
      expect(bad.defects.physics.overflow).toBeGreaterThan(0)
      expect(bad.defects.physics["off-slide"]).toBeGreaterThan(0)
      const good = await benchDeck(varied())
      expect(good.defects.checked).toBe(true)
      expect(good.defects.hard).toBe(0)
    },
  )
})

describe("composition and variety", () => {
  it("counts icon art and skips lines with no stroke", async () => {
    const icon = {
      type: "shape" as const,
      name: "Lambda",
      props: { box: box(160, 200, 96, 96), geometry: { kind: "icon" as const, name: "aws/lambda" } },
    }
    const bare = {
      type: "shape" as const,
      name: "Bare",
      props: {
        box: box(0, 0, 1920, 1080),
        fills: [{ kind: "solid" as const, color: testTheme.colors.accent1 }],
        strokes: [],
        geometry: {
          kind: "line" as const,
          start: { x: 0, y: 0 },
          end: { x: 1920, y: 1080 },
          route: "straight" as const,
          arrows: ["none", "none"] as const,
        },
      },
    }
    expect((await benchDeck(one([icon]))).variety.blank).toBe(0)
    expect((await benchDeck(one([bare]))).variety).toMatchObject({ blank: 1, coverage: 0 })
  })

  it("places layers inside a turned frame where they show", async () => {
    const turned = (rotation: number) => ({
      children: [
        {
          type: "frame" as const,
          name: "Page",
          props: { box: { ...box(0, 0, 1920, 1080), rotation } },
          children: [shape("Corner", box(80, 80, 400, 200), "Corner")],
        },
      ],
    })
    const deck = doom.doomFromTree({ theme: testTheme, slides: [turned(0), turned(180)] as never }).doom
    expect((await benchDeck(deck)).variety).toMatchObject({ layouts: 2, repeats: 0 })
  })

  it("reads layouts and coverage from painted layers inside frames", async () => {
    const page = (children: readonly unknown[]) => ({
      children: [{ type: "frame" as const, name: "Page", props: { box: box(0, 0, 1920, 1080) }, children }],
    })
    const deck = doom.doomFromTree({
      theme: testTheme,
      slides: [
        page([shape("Column", box(80, 200, 1760, 600), "One column")]),
        page([shape("Left", box(80, 200, 800, 600), "Left"), shape("Right", box(1040, 200, 800, 600), "Right")]),
        page([]),
      ] as never,
    }).doom
    const variety = (await benchDeck(deck)).variety
    expect(variety.layouts).toBe(3)
    expect(variety.blank).toBe(1)
    expect(variety.coverage).toBeLessThan(0.5)
  })

  it("counts distinct layouts, neighbour repeats and type scale", async () => {
    const mixed = (await benchDeck(varied())).variety
    expect(mixed.slides).toBe(3)
    expect(mixed.layouts).toBe(3)
    expect(mixed.repeats).toBe(0)
    expect(mixed.sizes.ratio).toBeGreaterThan(1)
    expect(mixed.sizes.max).toBeGreaterThan(mixed.sizes.min)
    expect(mixed.coverage).toBeGreaterThan(0)
    expect(mixed.blank).toBe(0)
    expect(mixed.native).toBe(6)
    expect(mixed.linked).toBe(0)
    const same = (await benchDeck(repeated())).variety
    expect(same.layouts).toBe(1)
    expect(same.repeats).toBe(2)
  })

  it("counts a slide with nothing on it as blank", async () => {
    const empty = doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom
    const variety = (await benchDeck(empty)).variety
    expect(variety).toMatchObject({ slides: 1, blank: 1, coverage: 0, sizes: { min: 0, max: 0, ratio: 0 } })
  })
})

describe("survival", () => {
  it("fails an edit that leaves new physics defects behind", { timeout: scriptLimits.ms * 8 }, async () => {
    const { defects, survival } = await benchDeck(one([fixed("Tight", box(160, 300, 240, 80), "Hi")]))
    expect(defects.hard).toBe(0)
    expect(survival.text).toBe(false)
    expect(survival.notes).toContain("text: new physics defects overflow")
  })

  it("does not edit or undo text nobody can see", { timeout: scriptLimits.ms * 8 }, async () => {
    const hidden = {
      type: "shape" as const,
      name: "Hidden",
      props: { box: box(160, 300, 800, 100), hidden: true, text: words("Secret") },
    }
    const { survival } = await benchDeck(one([hidden]))
    expect(survival.text).toBe(false)
    expect(survival.undo).toBe(false)
  })

  it(
    "leaves pictures it cannot size unchecked unless the caller sizes them",
    { timeout: scriptLimits.ms * 8 },
    async () => {
      const asset = storedPicture("c".repeat(64))
      const photo = {
        type: "shape" as const,
        name: "Photo",
        props: { box: box(160, 200, 800, 600), fills: [{ kind: "image" as const, asset, fit: "crop" as const }] },
      }
      expect((await benchDeck(one([photo]))).defects.checked).toBe(false)
      const images = async (_deck: unknown, names: readonly string[]) =>
        new Map(names.map((name) => [name, { ok: true as const, asset, width: 2400, height: 1800 }]))
      const sized = await benchDeck(one([photo]), { images })
      expect(sized.defects.checked).toBe(true)
      expect(sized.defects.hard).toBe(0)
    },
  )

  it("edits, restyles, resizes, undoes and exports a sound deck", { timeout: scriptLimits.ms * 8 }, async () => {
    const { survival } = await benchDeck(varied())
    expect(survival).toEqual({ text: true, restyle: true, resize: true, undo: true, export: true, notes: [] })
  })

  it("hands the resolved slides to a PDF writer and checks its bytes", { timeout: scriptLimits.ms * 8 }, async () => {
    const seen: number[] = []
    const pdf = async (slides: readonly { readonly nodes: readonly unknown[] }[]) => {
      seen.push(slides.length)
      return new TextEncoder().encode("%PDF-1.7")
    }
    expect((await benchDeck(varied(), { pdf })).survival.export).toBe(true)
    expect(seen).toEqual([3])
    const junk = async () => new TextEncoder().encode("nope")
    const failed = (await benchDeck(varied(), { pdf: junk })).survival
    expect(failed.export).toBe(false)
    expect(failed.notes).toContain("export: not a PDF")
  })

  it("reports a deck with no text to edit instead of throwing", { timeout: scriptLimits.ms * 8 }, async () => {
    const empty = doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom
    const { survival } = await benchDeck(empty)
    expect(survival.text).toBe(false)
    expect(survival.undo).toBe(false)
    expect(survival.notes).toContain("text: no text layer to edit")
    expect(survival.export).toBe(true)
  })

  it("restyles a deck already on the house style to a different theme", { timeout: scriptLimits.ms * 8 }, async () => {
    const house = doom.doomFromTree({
      theme: newDeckTheme,
      slides: [{ children: [shape("Words", box(160, 300, 800, 200), "Hello")] }],
    }).doom
    const { survival } = await benchDeck(house)
    expect(survival.restyle).toBe(true)
    expect(survival.notes).toEqual([])
  })

  it("names a restyle to a style that does not exist", { timeout: scriptLimits.ms * 8 }, async () => {
    const { survival } = await benchDeck(varied(), { style: "no-such-style" })
    expect(survival.restyle).toBe(false)
    expect(survival.notes.some((note) => note.startsWith("restyle:"))).toBe(true)
  })
})

describe("arm comparison", () => {
  const scored = (hard: number, layouts: number, turns: number): DeckScore => ({
    defects: splitDefects({ overflow: hard, "lone-word": 1 }),
    variety: {
      slides: 4,
      layouts,
      repeats: 4 - layouts,
      sizes: { min: 16, max: 64, ratio: 4, steps: 4 },
      coverage: 0.5,
      blank: 0,
      native: 8,
      linked: 0,
    },
    survival: { text: true, restyle: true, resize: true, undo: true, export: true, notes: [] },
    telemetry: { turns, toolCalls: turns * 2, ops: 40, ms: 1000, cost: 0.1 },
  })

  it("marks each metric better, worse or same in the right direction", () => {
    const rows = compareArms(
      { name: "main", scores: [scored(4, 2, 10), scored(2, 2, 10)] },
      { name: "head", scores: [scored(0, 4, 12), scored(0, 4, 12)] },
    )
    const verdict = (label: string) => rows.find((row) => row.label === label)
    expect(verdict("Physics defects per deck")).toEqual({
      label: "Physics defects per deck",
      baseline: 3,
      candidate: 0,
      verdict: "better",
    })
    expect(verdict("Distinct layouts per slide")?.verdict).toBe("better")
    expect(verdict("Repeated neighbour layouts")?.verdict).toBe("better")
    expect(verdict("Turns")?.verdict).toBe("worse")
    expect(verdict("Ops")?.verdict).toBe("same")
    expect(verdict("Brief facts kept")?.verdict).toBe("unknown")
  })

  it("leaves defect rows unknown when an arm went unchecked and judges no direction for scale or coverage", () => {
    const blind = { ...scored(0, 2, 10), defects: splitDefects({}, false) }
    const wider = { ...scored(0, 2, 10), variety: { ...scored(0, 2, 10).variety, coverage: 0.9 } }
    const rows = compareArms(
      { name: "main", scores: [scored(2, 2, 10)] },
      { name: "head", scores: [scored(0, 2, 10), blind] },
    )
    expect(rows.find((row) => row.label === "Physics defects per deck")?.verdict).toBe("unknown")
    expect(rows.find((row) => row.label === "Decks free of physics defects")?.verdict).toBe("unknown")
    const covered = compareArms({ name: "main", scores: [scored(0, 2, 10)] }, { name: "head", scores: [wider] })
    expect(covered.find((row) => row.label === "Page coverage")?.verdict).toBe("differs")
  })

  it("calls a metric unknown when telemetry is missing for any deck", () => {
    const blind = { ...scored(0, 2, 1), telemetry: {} }
    const rows = compareArms(
      { name: "main", scores: [scored(0, 2, 1), scored(0, 2, 9)] },
      { name: "head", scores: [scored(0, 2, 1), blind] },
    )
    expect(rows.find((row) => row.label === "Turns")?.verdict).toBe("unknown")
  })

  it("prints a side-by-side table", () => {
    const report = armReport({ name: "main", scores: [scored(2, 2, 10)] }, { name: "head", scores: [scored(0, 4, 12)] })
    expect(report).toContain("head (1 deck) against main (1 deck): 4 better, 2 worse, 8 same.")
    expect(report).toContain("| Metric | main | head | Verdict |")
    expect(report).toContain("| Physics defects per deck | 2 | 0 | better |")
    expect(report).toContain("| Brief facts kept | n/a | n/a | n/a |")
  })
})
