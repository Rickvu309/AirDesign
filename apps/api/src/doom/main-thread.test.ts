import * as doom from "@airdesign/doom"
import { lineProblems, problemRules } from "@airdesign/taste"
import { describe, expect, it, vi } from "vitest"

import { FontMetrics } from "../platform/font-metrics.js"
import { FontSource } from "../platform/font-source.js"
import {
  acrossTheSlide,
  agentOn,
  box,
  checked,
  deck,
  grid,
  hostile,
  ink,
  labelled,
  many,
  short,
  text,
} from "./testing/heavy-slides.js"

const stepLimit = 6_000_000
const labelLimit = 9_000_000

const free = (x1: number, y1: number, x2: number, y2: number) => ({
  type: "shape" as const,
  props: {
    geometry: {
      kind: "line" as const,
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
      route: "straight" as const,
      arrows: ["none", "arrow"] as const,
    },
    strokes: ink,
  },
})

const overOne: Record<string, readonly [() => doom.Doom, string]> = {
  "the counted steps of placing line labels": [
    () => deck(labelled(60, 440)),
    "has too many line labels crossing other lines to place in time",
  ],
  "the counted steps of the layout check": [
    () => deck(many(1_000, () => text("Q3 12%", box(100, 100, 600, 200)))),
    "has too many layers on and over its text to compare in time",
  ],
  "the counted steps of the line check": [
    () => deck(many(480, (at) => free(at * 4, 0, 1900 - at * 4, 1080))),
    "has too many layers on and over its text to compare in time",
  ],
  "the text layers": [
    () => deck(many(1_001, (at) => text("Q3", box((at % 25) * 76, Math.floor(at / 25) * 26, 74, 24)))),
    "has 1,001 text layers, more than the 1,000 checked on one slide",
  ],
  "the characters": [
    () => deck(many(3, (at) => text("word ".repeat(1_400), box(at * 640, 0, 620, 1080)))),
    "has 21,000 characters of text, more than the 20,000 checked on one slide",
  ],
  "the lines": [
    () => deck(many(501, (at) => free(10, at * 2, 300, at * 2))),
    "has 501 lines, more than the 500 checked on one slide",
  ],
}

async function stepsOf(make: () => doom.Doom) {
  const metrics = new FontMetrics(new FontSource(undefined))
  const fold = make()
  return Promise.all(
    doom.slidesOf(fold).map(async ({ id: slide }) => {
      const measured = await metrics.measure([fold])
      if (typeof measured === "string") throw new Error(measured)
      const limit = stepLimit
      const resolved = doom.resolveSlideChecked(
        fold,
        slide,
        measured.measure,
        doom.solveLayout(fold, slide, measured.measure),
        { limit: labelLimit },
      )
      const layers = resolved.layers === "stopped" ? [] : resolved.layers
      const laid = doom.slideLayoutChecked(fold, slide, layers, measured.measure, problemRules, measured.missing, {
        limit,
      })
      const tally = { work: 0, limit }
      lineProblems(fold, layers, "reported", { tally })
      const kept = laid.problems === "stopped" ? 0 : laid.problems.length
      return {
        layout: resolved.work,
        check: laid.work,
        lines: tally.work,
        found: kept + lineProblems(fold, layers).length,
      }
    }),
  )
}

describe("an agent's layout check is bounded by counted steps, not by the clock", () => {
  for (const [name, make] of Object.entries(checked))
    it(`checks ${name} within the steps one slide may take`, { timeout: 120_000 }, async () => {
      for (const { layout, check, lines } of await stepsOf(make)) {
        expect(layout).toBeLessThan(labelLimit * 0.6)
        expect(check).toBeLessThan(stepLimit * 0.6)
        expect(lines).toBeLessThan(stepLimit * 0.6)
      }
      const { run } = await agentOn(make)
      expect(String((await run("findings().note ?? ''")).result)).not.toContain("went unchecked")
    })

  it("still checks an architecture whose 200 labelled lines cross the slide, past the other steps' limit", async () => {
    const { layout } = (await stepsOf(acrossTheSlide))[0]!
    expect(layout).toBeGreaterThan(stepLimit)
    expect(layout).toBeLessThan(labelLimit)
    const { run } = await agentOn(acrossTheSlide)
    expect(String((await run("findings().note ?? ''")).result)).not.toContain("went unchecked")
  }, 120_000)

  for (const [name, make] of Object.entries(hostile))
    it(`stops ${name} at the steps one slide may take, or before`, { timeout: 120_000 }, async () => {
      const steps = await stepsOf(make)
      const { run } = await agentOn(make)
      const note = String((await run("findings().note ?? ''")).result)
      const over = steps.some(
        ({ layout, check, lines }) => layout > labelLimit || check > stepLimit || lines > stepLimit,
      )
      if (over) expect(note).toContain("went unchecked")
      else expect(note).not.toMatch(/has too many (layers on and over its text|line labels)/)
      await run('update({ target: "n:4", name: "Renamed" })')
    })

  for (const [limit, [make, words]] of Object.entries(overOne))
    it(`names a slide past ${limit} as unchecked, and nothing else stops it`, { timeout: 120_000 }, async () => {
      const { run } = await agentOn(make)
      const found = (await run("findings()")).result as { clean: boolean; note: string }
      expect(found.clean).toBe(false)
      expect(found.note).toContain(words)
    })

  const turnsDuring = async (make: () => doom.Doom) => {
    const { run } = await agentOn(make)
    const immediate = vi.spyOn(globalThis, "setImmediate")
    try {
      await run("findings().note ?? ''")
      return immediate.mock.calls.length
    } finally {
      immediate.mockRestore()
    }
  }

  it(
    "gives a turn of the event loop back between the layout, check and line check of a slide of 300 layers or more",
    { timeout: 120_000 },
    async () => {
      const slides = 6
      const heavy = () =>
        deck(
          ...many(slides, () => [
            ...many(350, (at) => ({ type: "shape" as const, props: { box: grid(at) } })),
            ...many(50, (at) => text(short, box((at % 10) * 190, 600 + Math.floor(at / 10) * 90, 180, 80))),
          ]),
        )
      expect(await turnsDuring(heavy)).toBeGreaterThanOrEqual(2 * (3 * slides - 1))
    },
  )

  it(
    "gives a turn back after each slide whose line labels stopped, however few its layers",
    { timeout: 120_000 },
    async () => {
      const slides = 3
      expect(await turnsDuring(() => deck(...many(slides, () => labelled(80, 0))))).toBeGreaterThanOrEqual(
        2 * (slides - 1),
      )
    },
  )

  it(
    "gives no turn back for a few small slides, so an ordinary edit costs no more than before",
    { timeout: 120_000 },
    async () => {
      const small = () => deck(...many(3, () => many(12, (at) => text(short, box(at * 150, 100, 140, 60)))))
      expect(await turnsDuring(small)).toBeLessThan(2)
    },
  )

  it(
    "gives a turn back between a slide's layout and placing its labels, on a slide of 600 narrow texts",
    { timeout: 120_000 },
    async () => {
      const narrow = () => deck(many(600, (at) => text("ab ".repeat(11), box(100 + (at % 3), 100, 6, 40))))
      expect(await turnsDuring(narrow)).toBeGreaterThanOrEqual(2 * 3)
    },
  )

  it(
    "gives turns back while it turns a slide of long texts into words for get and reads them for placeholders in findings",
    { timeout: 120_000 },
    async () => {
      const lines = () =>
        deck(many(1_200, (at) => text(`${"a".repeat(38)}\n`.repeat(doom.limits.paragraphs - 1), box(at, 100, 400, 60))))
      for (const script of ["get({ target: get().slides[0] }).nodes.length", "findings().note ?? ''"]) {
        const { run, decks } = await agentOn(lines)
        for (const id of decks.keys()) decks.set(id, lines())
        const immediate = vi.spyOn(globalThis, "setImmediate")
        try {
          await run(script)
          expect(immediate.mock.calls.length).toBeGreaterThanOrEqual(2 * 3)
        } finally {
          immediate.mockRestore()
        }
      }
    },
  )

  it("gives turns back inside placing one slide's line labels", { timeout: 120_000 }, async () => {
    expect(await turnsDuring(acrossTheSlide)).toBeGreaterThanOrEqual(2 * 6)
  })

  it("counts every finding of a slide with more of one kind than an answer keeps", { timeout: 120_000 }, async () => {
    const crowded = () => deck(...many(2, () => labelled(40, 0)))
    const total = (await stepsOf(crowded)).reduce((sum, { found }) => sum + found, 0)
    const { run } = await agentOn(crowded)
    const all = (await run("findings()")).result as { findings: readonly unknown[]; more?: Record<string, number> }
    const counted = all.findings.length + Object.values(all.more ?? {}).reduce((sum, count) => sum + count, 0)
    expect(counted).toBe(total)
  })
})

const cylinders = (count: number) =>
  JSON.stringify(
    Array.from({ length: count }, (_, at) => ({
      name: `S${String(at)}`,
      group: "pile",
      kind: "cylinder",
      tone: at === 0 ? "lit" : "base",
      at: [(at % 10) * 3, Math.floor(at / 10) * 3, (at % 3) * 2],
      radius: 4,
      height: 3,
    })),
  )

describe("an agent's figure is checked for parts that pass through each other before it paints", () => {
  for (const count of [100, 200])
    it(`refuses ${String(count)} cylinders that pass through each other, naming two of them`, async () => {
      const { fold, run } = await agentOn(() => deck([]))
      const slide = doom.slidesOf(fold)[0]!.id
      await expect(
        run(
          `insert({ kind: "block", block: "figure", parent: ${JSON.stringify(slide)}, groups: [{ name: "pile", apart: [0, 0, 0] }], parts: ${cylinders(count)} })`,
        ),
      ).rejects.toThrow(/\\"S\d+\\" (and \\"S\d+\\" pass through each other|sinks [\d.]+ into \\"S\d+\\")/)
    })
})

const pulleys = (count: number) =>
  JSON.stringify(
    Array.from({ length: count }, (_, at) => ({
      name: `P${String(at)}`,
      kind: "turned",
      tone: at === 0 ? "lit" : "base",
      at: [0, 0, at * 3],
      axis: "z",
      profile: [
        [0, 40],
        [1, 40],
        [1, 30],
        [2, 30],
        [2, 40],
        [3, 40],
      ],
    })),
  )

const heap = (count: number) =>
  JSON.stringify(
    Array.from({ length: count }, (_, at) => ({
      name: `B${String(at)}`,
      kind: "ball",
      tone: at === 0 ? "lit" : "base",
      at: [(at % 10) * 3, Math.floor(at / 10) * 3, 0],
      radius: 4,
    })),
  )

describe("an agent's figure of round parts stops at the painter's counted steps", () => {
  it("refuses 200 stacked turned pulleys as taking too long to draw", async () => {
    const { fold, run } = await agentOn(() => deck([]))
    const slide = doom.slidesOf(fold)[0]!.id
    await expect(
      run(`insert({ kind: "block", block: "figure", parent: ${JSON.stringify(slide)}, parts: ${pulleys(200)} })`),
    ).rejects.toThrow(/takes too long to draw/)
  })

  it("refuses 200 balls that pass through each other, naming two of them", async () => {
    const { fold, run } = await agentOn(() => deck([]))
    const slide = doom.slidesOf(fold)[0]!.id
    await expect(
      run(`insert({ kind: "block", block: "figure", parent: ${JSON.stringify(slide)}, parts: ${heap(200)} })`),
    ).rejects.toThrow(/\\"B\d+\\" and \\"B\d+\\" pass through each other/)
  })
})
