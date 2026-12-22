import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles, variablesOf } from "../../../index.js"
import { sampleOf } from "../../../testing/samples.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})
const least = blocks().find(({ name }) => name === "takeaways")!.minimum.w

function drawn(props: object, look = "consulting", format = formats[0]!, w?: number) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block("takeaways", props, { theme, size: format.size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const placed = {
    ...tree,
    props: {
      ...(tree.props as object),
      box: { ...box, x: Number(variables["layout.margin.side"]), y: 0, w: w ?? box.w },
    },
  }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const fold = grown.doom
  const layers = new Map<string, { readonly box: doom.Box; readonly node: doom.Node }>()
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const each of nodes) {
      const node = fold.nodes.get(each.id as doom.NodeId)!
      const box = { ...each.box, x: at.x + each.box.x, y: at.y + each.box.y }
      layers.set(doom.propOf(node, "name") ?? "", { box, node })
      walk(each.children, box)
    }
  }
  walk(doom.resolveSlide(fold, grown.slides[0]!, estimate), { x: 0, y: 0 })
  const layer = (name: string) => {
    const found = layers.get(name)
    if (found === undefined) throw new Error(`no layer named ${name}`)
    return found
  }
  return { layers, layer, problems: doom.layoutProblems(fold, grown.slides, estimate, problemRules) }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`takeaways drew ${JSON.stringify(props)}`)
}

const point = (lead: string, support = "") => ({ lead, support })
const leads = [
  "Demand in Benelux can carry 40 stores",
  "Net store costs land within 2 points of the Nordic average",
  "The two market leaders sell only in stores",
  "The stores pay back in 26 months, inside the 36-month limit",
]
const textOf = (node: doom.Node) => doom.propOf(node, "text")!

describe("the takeaways", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own width and at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        expect(drawn({}, id, format, least).problems).toEqual([])
      })

  it("stacks one point per row in one column, each under its rule, its bold lead above its smaller support", () => {
    const { layer } = drawn({})
    const rows = leads.map((lead) => layer(`Takeaway: ${lead}`))
    expect(new Set(rows.map(({ box }) => box.x)).size).toBe(1)
    rows.slice(1).forEach(({ box }, at) => expect(box.y).toBeGreaterThan(rows[at]!.box.y + rows[at]!.box.h))
    const strokes = doom.propOf(layer(`Takeaway: ${leads[0]!}`).node, "stroke")!
    expect(strokes.sides).toEqual({ t: strokes.weight })
    const lead = layer(`Point: ${leads[0]!} lead`)
    const support = layer(`Point: ${leads[0]!} support`)
    expect(textOf(lead.node).spans.every((span) => span.bold === true)).toBe(true)
    expect(support.box.y).toBeGreaterThanOrEqual(lead.box.y + lead.box.h)
    expect(textOf(support.node).style).toBe("body2")
    expect(textOf(lead.node).style).toBe("body")
  })

  it("keeps a lead's last two words together so no line holds one word", () => {
    const { layer } = drawn({})
    expect(textOf(layer(`Point: ${leads[0]!} lead`).node).chars).toBe("Demand in Benelux can carry 40\u00a0stores")
  })

  it("drops the support of a point that has none and keeps the leads level at the left", () => {
    const { layers, layer } = drawn({
      points: [
        point("Margins hold at 41%", "Two points above target"),
        point("Churn fell to 3%"),
        point("Costs fell 6%", "Energy and freight"),
      ],
    })
    expect(layers.has("Point: Churn fell to 3% support")).toBe(false)
    expect(layer("Point: Churn fell to 3% lead").box.x).toBe(layer("Point: Margins hold at 41% lead").box.x)
  })

  it("adds an optional heading and bullets the default points", () => {
    expect(drawn({}).layers.has("Title")).toBe(false)
    const title = "Four findings support opening 40 stores in Benelux"
    const { layer } = drawn({ title })
    expect(textOf(layer("Title").node).chars.replaceAll("\u00a0", " ")).toBe(title)
    const lead = layer(`Point: ${leads[0]!} lead`)
    expect(textOf(lead.node).paras[0]?.list).toBe("bullet")
    expect(layer("Title").box.y).toBeLessThan(lead.box.y)
  })

  it("draws bullets for the shared bullet choice and the saved plain choice", () => {
    for (const marker of ["bullet", "plain"]) {
      const { layer } = drawn({ marker })
      expect(textOf(layer(`Point: ${leads[0]!} lead`).node).paras[0]?.list).toBe("bullet")
    }
  })

  it("numbers the points from 1 only when asked, with the lead beside its number", () => {
    expect(drawn({}).layers.has(`Point: ${leads[0]!} number`)).toBe(false)
    const { layer } = drawn({ marker: "number" })
    expect(textOf(layer(`Point: ${leads[2]!} number`).node).chars).toBe("3")
    expect(layer(`Point: ${leads[2]!} lead`).box.x).toBeGreaterThan(layer(`Point: ${leads[2]!} number`).box.x)
  })

  it("states the payback order and ranks the numbered sample from fastest to slowest", () => {
    const { layer } = drawn(sampleOf("takeaways", "number"))
    expect(textOf(layer("Title").node).chars.replaceAll("\u00a0", " ")).toContain("fastest first")
    const markets = ["Antwerp", "Rotterdam", "Brussels", "Utrecht"]
    const payback = [20, 24, 28, 32]
    markets.forEach((market, at) => {
      const point = `Point: ${market} pays back in ${String(payback[at])} months`
      expect(textOf(layer(`${point} number`).node).chars).toBe(String(at + 1))
    })
  })

  it("takes six to nine points with leads only", () => {
    const leads = ["Sales rose 8%", "Margins held", "Churn fell", "Costs fell 6%", "Stock turns rose", "Returns fell"]
    expect(drawn({ points: leads.map((lead) => point(lead)) }).problems).toEqual([])
    expect(drawnNotes("takeaways", { points: leads.map((lead) => point(lead)) }).notes).toEqual([])
  })

  it("refuses no points and a point with no lead", () => {
    expect(refusal({ points: [] })).toMatchObject({ field: "points" })
    expect(refusal({ points: [point("One"), point(" "), point("Three")] }).message).toContain("lead")
  })

  it("adds no note to its own sample", () => {
    expect(drawnNotes("takeaways", {}).notes).toEqual([])
  })

  it.each([
    ["two points", { points: [point("One"), point("Two")] }, [noted("points", "block-count", "statement block")]],
    [
      "ten points",
      { points: Array.from({ length: 10 }, (_, at) => point(`Point ${String(at)}`)) },
      [noted("points", "block-count", "10 points")],
    ],
    [
      "a lead past twenty words",
      { points: [point("One"), point("word ".repeat(21).trim()), point("Three")] },
      [noted("points.1.lead", "block-words", "21 words")],
    ],
    [
      "six points with support",
      { points: Array.from({ length: 6 }, (_, at) => point(`Point ${String(at)}`, "A fact")) },
      [noted("points", "block-form", "6 points with support")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("takeaways", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })

  it("sets points past one column's height in two columns, read down then across", () => {
    const leads = ["Sales rose 8%", "Margins held", "Churn fell", "Costs fell 6%", "Stock turns rose", "Returns fell"]
    const { layer, problems } = drawn({ points: leads.map((lead) => point(lead, "A fact")) })
    const [first, second, , fourth] = leads.map((lead) => layer(`Takeaway: ${lead}`).box)
    expect(second!.x).toBe(first!.x)
    expect(second!.y).toBeGreaterThan(first!.y)
    expect(fourth!.y).toBe(first!.y)
    expect(fourth!.x).toBeGreaterThan(first!.x + first!.w)
    expect(problems).toEqual([])
  })
})
