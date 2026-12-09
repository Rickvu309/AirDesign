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
    slides: [{ children: [block("stakeholder-map", props, { theme, size })] }],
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
    box: (name: string) => boxes.get(name)!,
    words: (name: string) => doom.propOf(nodes.get(name), "text")?.chars,
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const ward = {
  topic: "Closing the night ward at St Anne's",
  stakeholders: [
    { name: "Ward nurses", group: "Staff", stance: "against", influence: "medium" },
    { name: "Consultants", group: "Staff", stance: "neutral", influence: "high" },
    { name: "Trust board", group: "Leaders", stance: "for", influence: "high" },
    { name: "Patient forum", group: "Public", stance: "unknown" },
  ],
  links: [
    { from: "Consultants", to: "Trust board", says: "Petition" },
    { from: "Patient forum", to: "Trust board", says: "Questions" },
  ],
}

describe("stakeholder-map", () => {
  it("names the topic, sets each group in its own named column and writes every stance in words", () => {
    const map = drawn(ward)
    expect(map.words("Topic")).toBe("Closing the night ward at St Anne's")
    expect(map.box("Ward nurses").x).toBe(map.box("Consultants").x)
    expect(map.box("Ward nurses").x).toBeLessThan(map.box("Trust board").x)
    expect(map.box("Trust board").x).toBeLessThan(map.box("Patient forum").x)
    expect(map.words("Group: Leaders")).toBe("Leaders")
    expect(map.words("Ward nurses")).toBe("Ward nurses\nAgainst, medium influence")
    expect(map.words("Patient forum")).toBe("Patient forum\nUnknown")
    expect(map.problems()).toEqual([])
  })

  it("labels each link with what passes along it", () => {
    const map = drawn(ward)
    expect(map.words("Consultants to Trust board")).toBe("Petition")
    expect(map.words("Patient forum to Trust board")).toBe("Questions")
  })

  it("draws its default without a problem", () => {
    expect(drawn({}).problems()).toEqual([])
  })

  const refused = (props: object) => () => block("stakeholder-map", props, { theme, size })

  it.each([
    ["no topic", { topic: " " }, /name the topic/],
    [
      "a stakeholder named twice",
      { stakeholders: [...ward.stakeholders, { name: "Consultants", group: "Staff" }] },
      /named twice/,
    ],
    [
      "six groups",
      { stakeholders: ["A", "B", "C", "D", "E", "F"].map((group) => ({ name: `In ${group}`, group })), links: [] },
      /5 at most/,
    ],
    ["a link to a stranger", { links: [{ from: "Ward nurses", to: "Mayor", says: "Calls" }] }, /not a stakeholder/],
    ["an unlabelled link", { links: [{ from: "Consultants", to: "Trust board", says: " " }] }, /say what passes/],
    [
      "a link across a group",
      { links: [{ from: "Ward nurses", to: "Patient forum", says: "Letters" }] },
      /neighbouring groups/,
    ],
    [
      "the same link twice",
      { links: [...ward.links, { from: "Consultants", to: "Trust board", says: "Letters" }] },
      /Consultants to Trust board is linked twice: say both in one label/,
    ],
  ])("refuses %s, naming the fix", (_, props, note) => {
    expect(refused({ ...ward, ...props })).toThrow(note)
  })
})
