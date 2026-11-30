import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles, variablesOf } from "./index.js"

const estimate = doom.measureWith({})
const { minimum, forms } = blocks().find(({ name }) => name === "funnel")!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, look = "consulting", format = formats[0]!, w?: number) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block("funnel", props, { theme, size: format.size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const at = { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, ...at, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const boxes = new Map<string, Box>()
  const words = new Map<string, string>()
  const walk = (resolved: readonly doom.Resolved[], from: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const own = { x: from.x + node.box.x, y: from.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      const name = doom.propOf(stored, "name") ?? ""
      boxes.set(name, own)
      const chars = doom.propOf(stored, "text")?.chars
      if (chars !== undefined) words.set(name, chars)
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  const origin = (tree.props as { origin: { form?: string } }).origin
  return {
    form: origin.form ?? forms[0]!.form,
    box: (name: string) => boxes.get(name),
    words: (name: string) => words.get(name),
    problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules),
  }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`funnel drew ${JSON.stringify(props)}`)
}

const pipeline = [
  { name: "Leads", count: 12400 },
  { name: "Qualified", count: 3720, reason: "Outside the target segment" },
  { name: "Proposal sent", count: 890, reason: "No budget this year" },
  { name: "Won", count: 214, reason: "Lost on price or timing" },
]

describe("the funnel", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own width and at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        expect(drawn({}, id, format, minimum.w).problems).toEqual([])
      })

  it("narrows its tiers at a steady rate to a neck two fifths as wide, every tier the same depth", () => {
    const funnel = drawn({ stages: pipeline })
    const tiers = pipeline.map((_, at) => funnel.box(`Tier ${String(at + 1)}`)!)
    const widths = tiers.map(({ w }) => w)
    const steps = widths.slice(1).map((w, at) => widths[at]! - w)
    for (const step of steps) expect(step).toBeCloseTo(steps[0]!, 0)
    expect(widths.at(-1)! / widths[0]!).toBeCloseTo(0.4, 2)
    for (const { h } of tiers) expect(h).toBeCloseTo(tiers[0]!.h, 0)
    for (const { x, w } of tiers) expect(x + w / 2).toBeCloseTo(tiers[0]!.x + tiers[0]!.w / 2, 0)
  })

  it("keeps every count inside its tier and states the drop and its reason beside each stage after the first", () => {
    const funnel = drawn({ stages: pipeline })
    expect(pipeline.map((_, at) => funnel.words(`Value ${String(at + 1)}`))).toEqual(["12,400", "3,720", "890", "214"])
    expect(pipeline.map((_, at) => funnel.words(`Lost ${String(at + 1)}`))).toEqual([
      undefined,
      "−8,680",
      "−2,830",
      "−676",
    ])
    expect(funnel.words("Reason 2")).toBe("Outside the target segment")
    for (const at of [1, 2, 3, 4]) {
      const tier = funnel.box(`Tier ${String(at)}`)!
      const value = funnel.box(`Value ${String(at)}`)!
      expect(value.x).toBeGreaterThan(tier.x)
      expect(value.x + value.w).toBeLessThan(tier.x + tier.w)
      const drop = funnel.box(`Drop ${String(at)}`)
      if (drop !== undefined) expect(drop.x).toBeGreaterThan(tier.x + tier.w)
      const name = funnel.box(`Name ${String(at)}`)!
      expect(name.x + name.w).toBeLessThan(tier.x)
    }
  })

  it("sets each stage's name level with its count, and each drop on the line between the two stages it falls between", () => {
    const funnel = drawn({ stages: pipeline })
    const middle = ({ y, h }: Box) => y + h / 2
    for (const at of [1, 2, 3, 4]) {
      const tier = funnel.box(`Tier ${String(at)}`)!
      expect(middle(funnel.box(`Name ${String(at)}`)!)).toBeCloseTo(middle(tier), 0)
      expect(middle(funnel.box(`Value ${String(at)}`)!)).toBeCloseTo(middle(tier), 0)
    }
    for (const at of [2, 3, 4]) {
      const above = funnel.box(`Tier ${String(at - 1)}`)!
      const below = funnel.box(`Tier ${String(at)}`)!
      expect(middle(funnel.box(`Drop ${String(at)}`)!)).toBeCloseTo((above.y + above.h + below.y) / 2, 0)
    }
  })

  it("draws a screen by criteria with no counts, and marks one missing count without inventing a drop", () => {
    const screen = drawn({
      stages: [
        { name: "Long list", reason: "" },
        { name: "Strategic fit", reason: "Margin above 20%" },
        { name: "Shortlist", reason: "Passed the site audit" },
      ],
    })
    expect(screen.problems).toEqual([])
    expect(screen.words("Value 1")).toBeUndefined()
    expect(screen.words("Lost 2")).toBeUndefined()
    expect(screen.words("Reason 2")).toBe("Margin above 20%")
    const gap = drawn({ stages: pipeline.map((stage, at) => (at === 2 ? { ...stage, count: null } : stage)) })
    expect(gap.words("Value 3")).toBe("n/a")
    expect(gap.words("Lost 3")).toBeUndefined()
    expect(gap.words("Lost 4")).toBeUndefined()
    expect(gap.words("Reason 3")).toBe("No budget this year")
  })

  it("puts the words beside the funnel in a narrow box", () => {
    const narrow = drawn({}, "consulting", formats[0]!, minimum.w)
    expect(narrow.form).toBe("compact")
    expect(narrow.problems).toEqual([])
    const tier = narrow.box("Tier 2")!
    expect(narrow.box("Name 2")!.x).toBeGreaterThan(tier.x + tier.w)
    expect(narrow.box("Drop 2")!.x).toBeGreaterThan(tier.x + tier.w)
  })

  it("refuses two stages, more than six, a stage that grows, and a name used twice, saying what to use instead", () => {
    expect(refusal({ stages: pipeline.slice(0, 2) })).toMatchObject({
      field: "stages",
      message: expect.stringContaining("waterfall"),
    })
    const many = Array.from({ length: 7 }, (_, at) => ({ name: `Stage ${String(at)}`, count: 700 - at * 50 }))
    expect(refusal({ stages: many })).toMatchObject({ field: "stages", message: expect.stringContaining("table") })
    const rising = pipeline.map((stage, at) => (at === 2 ? { ...stage, count: 4000 } : stage))
    expect(refusal({ stages: rising })).toMatchObject({
      field: "stages",
      message: expect.stringContaining("column chart or a waterfall"),
    })
    const twice = pipeline.map((stage, at) => (at === 3 ? { ...stage, name: "Leads" } : stage))
    expect(refusal({ stages: twice })).toMatchObject({ field: "stages", message: expect.stringContaining("Leads") })
  })

  it("refuses a reason on the first stage, which loses nothing, and says what to do instead", () => {
    expect(refusal({ stages: pipeline.slice(1) })).toMatchObject({
      field: "stages",
      message: expect.stringContaining("add the stage it narrows from"),
    })
  })
})
