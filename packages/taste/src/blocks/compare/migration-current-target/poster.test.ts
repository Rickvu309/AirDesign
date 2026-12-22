import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import { lineProblems } from "../../../line-problems.js"
import { problemRules } from "../../../problem-rules.js"
import { styles } from "../../../variables/index.js"
import { migrationCurrentTargetPoster } from "./testing/poster-sample.js"
import { formats } from "../../../variables/index.js"
import { pastLimit } from "../../../testing/past-limit.js"

const [wide, standard] = formats
const measure = doom.measureWith({})
const name = "migration-current-target"
const sample = migrationCurrentTargetPoster
type Row = Record<string, string>
const current = sample.current as readonly Row[]
const target = sample.target as readonly Row[]
const zones = sample.zones as readonly string[]

function laid(props: Readonly<Record<string, unknown>>, theme = styles[0]!.theme, size = wide!.size) {
  const deck = { theme, size }
  const grown = doom.doomFromTree({ ...deck, slides: [{ children: [block(name, props, deck)] }] })
  const slide = grown.slides[0]!
  return { grown, slide, layers: doom.resolveSlide(grown.doom, slide, measure) }
}

const formOf = ({ grown, slide }: ReturnType<typeof laid>) =>
  doom.propOf(doom.childrenOf(grown.doom, slide)[0]!, "origin")?.form

const sizesOf = (layer: doom.Resolved): readonly number[] => [
  ...(layer.text?.lines.flatMap((line) => line.runs.map((run) => run.size)) ?? []),
  ...layer.children.flatMap(sizesOf),
]

const textsNamed = ({ grown }: ReturnType<typeof laid>, pattern: RegExp) =>
  [...grown.doom.nodes.values()].flatMap((node) =>
    pattern.test(doom.propOf(node, "name") ?? "")
      ? [(doom.propOf(node, "text")?.chars ?? "").replaceAll(" ", " ")]
      : [],
  )

describe("migration-current-target at poster size", () => {
  it.each(styles.map(({ id, theme }) => [id, theme] as const))(
    "draws its sample with no layout or line problem and no text under 24 px in %s",
    (_, theme) => {
      const drawn = laid(sample, theme)
      expect(formOf(drawn)).toBe("poster")
      expect(doom.slideLayoutProblems(drawn.grown.doom, drawn.slide, drawn.layers, measure, problemRules)).toEqual([])
      expect(lineProblems(drawn.grown.doom, drawn.layers)).toEqual([])
      expect(Math.min(...drawn.layers.flatMap(sizesOf))).toBeGreaterThanOrEqual(24)
    },
  )

  it("sets one row per ID with each state's name and its kind and technology as text", () => {
    const drawn = laid(sample)
    const ids = [...new Set([...current, ...target].map(({ id }) => id))]
    const tiers = textsNamed(drawn, /^ID \d+( tier)?$/).join(" ")
    for (const id of ids) expect(tiers).toContain(`ID ${id}`)
    for (const [state, list] of [
      ["current", current],
      ["target", target],
    ] as const)
      for (const part of list) {
        expect(textsNamed(drawn, new RegExp(`^ID ${part.id} ${state} name$`))).toEqual([part.name])
        expect(textsNamed(drawn, new RegExp(`^ID ${part.id} ${state} technology$`))).toEqual([
          `${part.type}, ${part.technology}`,
        ])
      }
  })

  it("names each change once on its own row and draws no key", () => {
    const drawn = laid(sample)
    for (const part of [...current, ...target])
      expect(textsNamed(drawn, new RegExp(`^ID ${part.id} change$`))).toEqual([part.status])
    expect(textsNamed(drawn, /^Key/)).toEqual([])
    expect(zones.length).toBe(5)
  })
  it("moves to the poster on auto only past the slide limits, and keeps the slide by default", () => {
    expect(formOf(laid({ ...sample, size: "auto" }))).toBe("poster")
    expect(formOf(laid({}))).toBeUndefined()
  })

  it("refuses a slide for five zones and a narrow slide for the poster", () => {
    expect(() => laid({ ...sample, size: "slide" })).toThrow(/use auto or poster/)
    expect(() => laid(sample, styles[0]!.theme, standard!.size)).toThrow(/needs a wide slide/)
  })

  it("notes a sixth zone and draws it, and refuses more rows than the poster holds", () => {
    const zone = (at: number) => `Extra ${String(at)}`
    const extra = (count: number) => {
      const added = (technology: string) =>
        Array.from({ length: count }, (_, at) => ({
          ...current[0]!,
          id: String(at + 20),
          zone: zone(at),
          technology,
          status: "Kept",
        }))
      return {
        ...sample,
        zones: [...zones, ...Array.from({ length: count }, (_, at) => zone(at))],
        current: [...current, ...added("Go")],
        target: [...target, ...added("Go")],
      }
    }
    expect(pastLimit(name, sample)).toEqual({ notes: [], problems: [] })
    expect(pastLimit(name, extra(1))).toEqual({
      notes: [
        expect.stringMatching(/^zones block-count: 6 zones are more than the 5/),
        expect.stringMatching(/^current block-count: 6 current parts/),
        expect.stringMatching(/^target block-count: 6 target parts/),
      ],
      problems: [],
    })
    expect(() => laid(extra(8))).toThrow(/px of height and the poster has/)
  })

  it("draws a zone with two parts in a panel, or none, when asked for the poster, and says so on auto", () => {
    const kept = (id: string, zone: string, called: string) => ({
      id,
      zone,
      name: called,
      type: "Service",
      technology: "Go",
      status: "Kept",
    })
    const both = [kept("1", "Web", "Site"), kept("2", "Web", "Shop")]
    const props = {
      size: "poster",
      zones: ["Web", "Data"],
      current: both,
      target: [...both, { ...kept("3", "Data", "Store"), status: "Added" }],
    }
    const drawn = laid(props)
    expect(formOf(drawn)).toBe("poster")
    expect(textsNamed(drawn, /^ID \d+ target name$/)).toEqual(["Site", "Shop", "Store"])
    expect(pastLimit(name, props)).toEqual({ notes: [], problems: [] })
    expect(() => laid({ ...props, size: "auto" })).toThrow(/Current holds 2 parts in Web.*set size to poster/)
    expect(() => laid({ ...props, zones: ["Web", "Data", "Queue"] })).toThrow(/"Queue" holds no part/)
  })
})
