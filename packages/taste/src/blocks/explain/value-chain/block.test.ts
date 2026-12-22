import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { minimum } = blocks().find(({ name }) => name === "value-chain")!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, look = "consulting", format = formats[0]!, room: { w?: number } = {}) {
  const { theme } = style(look)!
  const tree = block("value-chain", props, { theme, size: format.size, room })
  const box = (tree.props as { box: doom.Box }).box
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0, ...room } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const boxes = new Map<string, Box>()
  const nodes = new Map<string, doom.Node>()
  const walk = (resolved: readonly doom.Resolved[], from: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const own = { x: from.x + node.box.x, y: from.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      const name = doom.propOf(stored, "name") ?? ""
      boxes.set(name, own)
      nodes.set(name, stored)
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    box: (name: string) => boxes.get(name),
    words: (name: string) => {
      const node = nodes.get(name)
      return node === undefined ? undefined : doom.propOf(node, "text")?.chars
    },
    lists: (name: string) => doom.propOf(nodes.get(name)!, "text")!.paras.map(({ list }) => list),
    fill: (name: string) => doom.propOf(nodes.get(name)!, "fills")?.[0],
    problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules),
  }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`value chain drew ${JSON.stringify(props)}`)
}

const names = ["Growing", "Exporting", "Roasting", "Retailing"]
const stage = (name: string, detail = "Do the work", value = "") => ({ name, detail, value })

describe("the value chain", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own size and at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        expect(drawn({}, id, format, minimum).problems).toEqual([])
      })

  it("numbers the stage headers in the given order, independently of their activity lists", () => {
    const chain = drawn({ marker: "number" })
    expect(names.map((name) => chain.words(`Stage number: ${name}`))).toEqual(["1", "2", "3", "4"])
    const reversed = drawn({ stages: names.toReversed().map((name) => stage(name)) })
    expect(names.map((name) => reversed.words(`Stage number: ${name}`))).toEqual(["4", "3", "2", "1"])
  })

  it("fits the tenth stage's two-digit number and name at the minimum width", () => {
    const stages = [..."ABCDEFGHIJ"].map((name) => stage(name, ""))
    const chain = drawn({ stages, focus: "J", support: "" }, "consulting", formats[0]!, minimum)
    expect(chain.words("Stage number: J")).toBe("10")
    expect(chain.words("Stage: J")).toBe("J")
    expect(chain.problems).toEqual([])
  })

  it("runs the stages left to right in one row of chevrons of one height, each detail under its own stage", () => {
    const chain = drawn({})
    const chevrons = names.map((name) => chain.box(`Chevron: ${name}`)!)
    expect(names.map((name) => chain.words(`Stage: ${name}`))).toEqual(names)
    for (const [at, { x, y, h }] of chevrons.entries()) {
      expect(y).toBe(chevrons[0]!.y)
      expect(h).toBe(chevrons[0]!.h)
      if (at > 0) expect(x).toBeGreaterThan(chevrons[at - 1]!.x)
    }
    for (const [at, name] of names.entries()) {
      if (at > 0) {
        const { x, h } = chevrons[at]!
        expect(chain.box(`Stage number: ${name}`)!.x - (x + h / 2)).toBeGreaterThanOrEqual(12)
      }
      const detail = chain.box(`Activities: ${name}`)!
      expect(detail.y).toBeGreaterThan(chevrons[at]!.y + chevrons[at]!.h)
      expect(detail.x).toBeGreaterThanOrEqual(chevrons[at]!.x)
      expect(detail.x + detail.w).toBeLessThanOrEqual(chevrons[at]!.x + chevrons[at]!.w + 1)
    }
  })

  it("gives every stage its value, and a stage left without one reads Not measured", () => {
    expect(drawn({}).words("Value: Retailing")).toBe("60% of the price")
    const open = drawn({
      stages: [stage("Mine", "Dig", "12%"), stage("Smelt"), stage("Sell", "Ship", "70%")],
      focus: "",
    })
    expect(open.words("Value: Smelt")).toBe("Not measured")
    const none = drawn({ stages: [stage("Mine"), stage("Smelt"), stage("Sell")], focus: "" })
    expect(none.box("Value: Mine")).toBeUndefined()
  })

  it("bullets independent activities and lets an author number ordered steps", () => {
    expect(drawn({}).lists("Activities: Retailing")).toEqual(["bullet", "bullet"])
    expect(drawn({ marker: "number" }).lists("Activities: Growing")).toEqual(["number", "number"])
  })

  it("draws what spans every stage as one band across the chain, not as a stage", () => {
    const chain = drawn({})
    const band = chain.box("Support")!
    const first = chain.box("Chevron: Growing")!
    const last = chain.box("Chevron: Retailing")!
    expect(band.x).toBe(first.x)
    expect(band.x + band.w).toBeCloseTo(last.x + last.w, 0)
    expect(band.y + band.h).toBeLessThan(first.y)
    expect(drawn({ support: "" }).box("Support")).toBeUndefined()
  })

  it("keeps a stage with no detail yet in the row with its name and an empty detail column", () => {
    const chain = drawn({ stages: [stage("Mine"), stage("Smelt", ""), stage("Sell")], support: "", focus: "" })
    expect(chain.words("Stage: Smelt")).toBe("Smelt")
    expect(chain.box("Activities: Smelt")).toBeUndefined()
  })

  it("lights the stage the title is about", () => {
    const chain = drawn({})
    expect(chain.fill("Chevron: Retailing")).not.toEqual(chain.fill("Chevron: Roasting"))
    expect(drawn({ focus: "" }).fill("Chevron: Retailing")).toEqual(chain.fill("Chevron: Roasting"))
  })

  it("keeps every chevron one height when a long name wraps to two lines", () => {
    const long = drawn({
      stages: [stage("Lead generation"), stage("Investment facilitation and support"), stage("Aftercare")],
      support: "",
      focus: "",
    })
    const heights = ["Lead generation", "Investment facilitation and support", "Aftercare"].map(
      (name) => long.box(`Chevron: ${name}`)!.h,
    )
    expect(new Set(heights).size).toBe(1)
    expect(heights[0]).toBeGreaterThan(drawn({}).box("Chevron: Growing")!.h)
    expect(long.problems).toEqual([])
  })

  it("refuses two stages of one name, with the card's advice", () => {
    expect(refusal({ stages: [stage("Make"), stage("Make"), stage("Sell")], focus: "" }).message).toContain(
      'two stages are named "Make"',
    )
  })
})

it.each([
  [
    "two stages",
    {
      focus: "",
      stages: Array.from({ length: 2 }, (_, at) => ({ name: `Do ${String(at + 1)}`, detail: "Hand", value: "" })),
    },
    { field: "stages", code: "block-count", note: /before and after/ },
  ],
  [
    "an eleventh stage",
    {
      focus: "",
      stages: Array.from({ length: 11 }, (_, at) => ({ name: `Do ${String(at + 1)}`, detail: "Hand", value: "" })),
    },
    { field: "stages", code: "block-count", note: /11 stages are more than the 10 .* upstream and downstream/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("value-chain", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("value-chain", {}).notes).toEqual([])
  expect(
    notedDraw("value-chain", {
      focus: "",
      stages: Array.from({ length: 13 }, (_, at) => ({
        name: `Processing ${String(at + 1)}`,
        detail: "Hand",
        value: "",
      })),
    }).refused,
  ).toMatch(/^box: /)
})
