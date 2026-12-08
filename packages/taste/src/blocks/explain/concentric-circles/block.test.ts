import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object) {
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block("concentric-circles", props, { theme, size })] }],
  })
  const boxes = new Map<string, Box>()
  const nodes = new Map<string, doom.Node>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      boxes.set(doom.propOf(stored, "name") ?? "", box)
      nodes.set(doom.propOf(stored, "name") ?? "", stored)
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    box: (name: string) => boxes.get(name),
    words: (name: string) => doom.propOf(nodes.get(name), "text")?.chars,
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const care = {
  rings: [{ name: "Health system" }, { name: "Trust" }, { name: "Hospital" }, { name: "Ward" }],
  focus: "Ward",
}

describe("concentric-circles", () => {
  it("nests each ring inside the one around it on a shared bottom edge, the focus ring named as the focus", () => {
    const rings = drawn(care)
    const boxes = care.rings.map(({ name }) => rings.box(`Ring: ${name}`)!)
    boxes.slice(1).forEach((inner, at) => {
      const outer = boxes[at]!
      expect(inner.w).toBeLessThan(outer.w)
      expect(inner.x).toBeGreaterThan(outer.x)
      expect(inner.y + inner.h).toBeCloseTo(outer.y + outer.h)
    })
    expect(rings.words("Name: Ward")).toBe("Ward\nOur focus")
    expect(rings.box("Scale")).toBeUndefined()
    expect(rings.problems()).toEqual([])
  })

  it("prints each value, says the circles are not to scale and marks a missing value", () => {
    const rings = drawn({ rings: [{ name: "Market", value: "£9bn" }, { name: "Segment" }], focus: "" })
    expect(rings.words("Name: Market")).toBe("Market\n£9bn")
    expect(rings.words("Name: Segment")).toBe("Segment\nNot estimated")
    expect(rings.words("Scale")).toBe("Circles not to scale")
  })

  it("draws its default without a problem", () => {
    expect(drawn({}).problems()).toEqual([])
  })

  const refused = (props: object) => () => block("concentric-circles", props, { theme, size })

  it.each([
    ["one ring", { rings: [{ name: "Alone" }], focus: "" }, /KPI or a statement/],
    ["five rings", { rings: ["A", "B", "C", "D", "E"].map((name) => ({ name })), focus: "" }, /pyramid or layers/],
    ["a ring named twice", { rings: [{ name: "A" }, { name: "A" }], focus: "" }, /named "A"/],
    ["a focus that is no ring", { focus: "Elsewhere" }, /focus must be/],
  ])("refuses %s, naming the fix", (_, props, note) => {
    expect(refused(props)).toThrow(note)
  })
})
