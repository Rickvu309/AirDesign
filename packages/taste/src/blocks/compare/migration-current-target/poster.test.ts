import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import { lineProblems } from "../../../line-problems.js"
import { problemRules } from "../../../problem-rules.js"
import { styles } from "../../../variables/index.js"
import { migrationCurrentTargetPoster } from "./testing/poster-sample.js"
import { formats } from "../../../variables/index.js"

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

  it("offers a cut past the poster's zones", () => {
    const row = (list: readonly Row[], status: string) => ({ ...list[0]!, id: "9", zone: "Extra", status })
    expect(() =>
      laid({
        ...sample,
        zones: [...zones, "Extra"],
        current: [...current, { ...row(current, "Replaced"), technology: "Old" }],
        target: [...target, { ...row(target, "Replaced"), technology: "New" }],
      }),
    ).toThrow(/up to 5 zones.*split it by functional zone and repeat the aligned Current and Target layout/)
  })

  it("keeps one part in each zone of each panel", () => {
    const two = [...current, { ...current[0]!, id: "9", name: "Second", status: "Removed" }]
    expect(() => laid({ ...sample, current: two })).toThrow(/holds 2 parts in Web/)
  })
})
