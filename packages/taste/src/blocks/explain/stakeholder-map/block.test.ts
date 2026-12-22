import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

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

it.each([
  [
    "two stakeholders",
    {
      links: [],
      stakeholders: Array.from({ length: 2 }, (_, at) => ({
        name: `Party ${String(at + 1)}`,
        group: `Group ${String(at % 2)}`,
      })),
    },
    { field: "stakeholders", code: "block-count", note: /3 or more/ },
  ],
  [
    "a sixth group",
    {
      links: [],
      stakeholders: Array.from({ length: 12 }, (_, at) => ({
        name: `Party ${String(at + 1)}`,
        group: `Group ${String(at % 6)}`,
      })),
    },
    { field: "stakeholders", code: "block-count", note: /6 groups are more than the 5 .* table/ },
  ],
  [
    "a twenty-seventh stakeholder",
    {
      links: [],
      stakeholders: Array.from({ length: 27 }, (_, at) => ({
        name: `Party ${String(at + 1)}`,
        group: `Group ${String(at % 7)}`,
      })),
    },
    { field: "stakeholders", code: "block-count", note: /27 stakeholders are more than the 26/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("stakeholder-map", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("stakeholder-map", {}).notes).toEqual([])
  expect(
    notedDraw("stakeholder-map", {
      links: [],
      stakeholders: Array.from({ length: 60 }, (_, at) => ({
        name: `Party ${String(at + 1)}`,
        group: `Group ${String(at % 5)}`,
      })),
    }).refused,
  ).toMatch(/^box: .*px/)
})

it("notes a thirteenth link", () => {
  const stakeholders = Array.from({ length: 20 }, (_, at) => ({
    name: `Party ${String(at)}`,
    group: `Group ${String(Math.floor(at / 5))}`,
  }))
  const links = Array.from({ length: 13 }, (_, at) => ({
    from: `Party ${String(at)}`,
    to: `Party ${String(at + 5)}`,
    says: "Asks",
  }))
  const drawn = notedDraw("stakeholder-map", { stakeholders, links })
  expect(drawn.notes).toContainEqual(expect.objectContaining({ field: "links", code: "block-count" }))
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
})
