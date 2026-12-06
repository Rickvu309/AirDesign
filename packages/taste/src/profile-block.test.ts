import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, styles } from "./index.js"
import { sampleOf } from "./testing/samples.js"

const estimate = doom.measureWith({})
const neutral = styles.find(({ id }) => id === "neutral")!.theme
const least = blocks().find(({ name }) => name === "profile")!.minimum.w
const mark = "d".repeat(64)

type Layer = {
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly node: doom.Node
}

function drawn(props: object, { theme = neutral, size = formats[0]!.size, w = undefined as number | undefined } = {}) {
  const tree = block("profile", props, { theme, size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
  const layers = new Map<string, Layer>()
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const own = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      layers.set(doom.propOf(stored, "name") ?? "", { box: own, node: stored })
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return { layers, problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules) }
}

const facts = (count: number) =>
  Array.from({ length: count }, (_, at) => ({ label: `Fact ${String(at + 1)}`, value: `${String(at + 10)} units` }))

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`profile drew ${JSON.stringify(props)}`)
}

const chars = (layer: Layer | undefined) => doom.propOf(layer?.node, "text")?.chars

describe("the profile", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws its defaults and its sample in ${id} / ${format.name} with no problems, also at its minimum`, () => {
        expect(drawn({}, { theme, size: format.size }).problems).toEqual([])
        expect(drawn(sampleOf("profile"), { theme, size: format.size }).problems).toEqual([])
        expect(drawn(sampleOf("profile"), { theme, size: format.size, w: least }).problems).toEqual([])
      })

  it("shows a person in a circle beside the name, the role and its facts down two columns, each label above its value", () => {
    const { layers } = drawn(sampleOf("profile"))
    const picture = layers.get("Picture")!
    expect(doom.propOf(picture.node, "geometry")).toEqual({ kind: "ellipse" })
    expect(picture.box.x + picture.box.w).toBeLessThan(layers.get("Name")!.box.x)
    expect(chars(layers.get("Key: Fact: Longest single flight"))).toBe("Longest single flight")
    expect(chars(layers.get("Fact: Longest single flight"))).toBe("328\u00a0days")
    expect(layers.get("Fact: Longest single flight")!.box.y).toBeGreaterThan(
      layers.get("Key: Fact: Longest single flight")!.box.y,
    )
    expect(layers.get("Fact: Spacewalks")!.box.y).toBeGreaterThan(layers.get("Fact: Longest single flight")!.box.y)
    expect(layers.get("Fact: Farthest from Earth")!.box.x).toBeGreaterThan(
      layers.get("Fact: Longest single flight")!.box.x,
    )
  })

  it("shows an organisation by its logo, or by its name where no logo is given", () => {
    const logo = drawn({ subject: "Northwind", subjectKind: "organisation", picture: mark }).layers
    expect(logo.has("Picture mark")).toBe(true)
    const named = drawn({ subject: "Northwind", subjectKind: "organisation" }).layers
    expect(chars(named.get("Picture name"))).toBe("Northwind")
  })

  it("sets the first half of the facts in the left column and drops a fact with no value", () => {
    const { layers } = drawn({ facts: facts(8) })
    expect(layers.get("Fact: Fact 5")!.box.x).toBeGreaterThan(layers.get("Fact: Fact 1")!.box.x)
    expect(layers.get("Fact: Fact 5")!.box.y).toBe(layers.get("Fact: Fact 1")!.box.y)
    const kept = drawn({ facts: [...facts(3), { label: "Staff", value: "" }] }).layers
    expect(kept.has("Fact: Staff")).toBe(false)
  })

  it("refuses fewer than three facts with values, more than nine, and a value without its label", () => {
    expect(refusal({ facts: facts(2) })).toMatch(/three facts or more/)
    expect(refusal({ facts: facts(10) })).toMatch(/keep the 9 facts/)
    expect(refusal({ facts: [...facts(3), { label: "", value: "1795" }] })).toMatch(/give fact 4 a label/)
  })
})
