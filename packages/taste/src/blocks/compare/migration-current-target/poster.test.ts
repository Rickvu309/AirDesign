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

  it("keeps Current over Target as bands, with each zone named once as a plain heading above its column", () => {
    const { grown, layers } = laid(sample)
    const boxes = new Map<string, doom.Box>()
    const walk = (list: readonly doom.Resolved[], x: number, y: number) => {
      for (const layer of list) {
        const id = doom.readNodeId(layer.id)
        const label = doom.propOf(id === undefined ? undefined : grown.doom.nodes.get(id), "name") ?? ""
        const box = { ...layer.box, x: x + layer.box.x, y: y + layer.box.y }
        boxes.set(label, box)
        walk(layer.children, box.x, box.y)
      }
    }
    walk(layers, 0, 0)
    const above = boxes.get("Current")!
    const below = boxes.get("Target")!
    expect(above.y + above.h).toBeLessThanOrEqual(below.y)
    expect(above.w).toBe(below.w)
    const heads = zones.map((zone) => boxes.get(`Zone ${zone}`)!)
    expect(heads.map(({ x }) => x)).toEqual(heads.map(({ x }) => x).toSorted((a, b) => a - b))
    for (const zone of zones) expect(boxes.has(zone), `${zone} is no frame`).toBe(false)
    for (const head of heads) expect(head.y + head.h).toBeLessThanOrEqual(above.y)
    const first = boxes.get("Current 1")!
    expect(heads[0]!.x).toBe(first.x)
  })

  it("balances the key over its rows and keeps it close under the drawing", () => {
    const { grown, layers } = laid(sample)
    const found: { name: string; box: doom.Box }[] = []
    const walk = (list: readonly doom.Resolved[], x: number, y: number) => {
      for (const layer of list) {
        const id = doom.readNodeId(layer.id)
        const name = doom.propOf(id === undefined ? undefined : grown.doom.nodes.get(id), "name") ?? ""
        const box = { ...layer.box, x: x + layer.box.x, y: y + layer.box.y }
        found.push({ name, box })
        walk(layer.children, box.x, box.y)
      }
    }
    walk(layers, 0, 0)
    const words = found.filter(({ name }) => /^Key words \d+$/.test(name))
    const perRow = new Map<number, number>()
    for (const { box } of words) perRow.set(box.y, (perRow.get(box.y) ?? 0) + 1)
    const rows = [...perRow.values()]
    expect(Math.min(...rows)).toBeGreaterThanOrEqual(2)
    const band = found.find(({ name }) => name === "Target")!.box
    const top = Math.min(...words.map(({ box }) => box.y))
    expect(top - (band.y + band.h)).toBeLessThanOrEqual(60)
  })

  it("draws a part's own name and its ID and change mark on both panels", () => {
    const lines = textsNamed(laid(sample), /label$/).map((text) => text.replaceAll("\n", " "))
    expect(lines.filter((line) => line.includes("Storefront"))).toHaveLength(2)
    expect(lines.some((line) => line.endsWith("ID 1 · Replaced"))).toBe(true)
    expect(lines.some((line) => line.endsWith("ID 6 · Added"))).toBe(true)
  })

  it("keys the frame, the ID and each change mark the diagram uses", () => {
    expect(textsNamed(laid(sample), /^Key words \d+$/)).toEqual([
      "Dashed frame: state",
      "ID: one part in both states",
      "Kept: unchanged",
      "Replaced: new service",
      "Added: Target only",
      "Removed: Current only",
    ])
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
