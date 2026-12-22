import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blockOf, formats, problemRules, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, w?: number) {
  const room = w === undefined ? {} : { w }
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block("venn", props, { theme, size, room })] }],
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

const three = {
  sets: [{ name: "Need it" }, { name: "Do it well" }, { name: "Rivals weak" }],
  zones: [{ in: "Rivals weak + Need it + Do it well", says: "Sweet spot" }],
}

describe("venn", () => {
  it("overlaps two equal circles by half a diameter and names each set and the shared zone", () => {
    const venn = drawn({})
    const [one, two] = [venn.box("Set: Buy online"), venn.box("Set: Buy in store")]
    expect(one.w).toBe(two.w)
    expect(one.w).toBe(one.h)
    expect((two.x - one.x) / one.w).toBe(0.5)
    expect(venn.words("Name: Buy online")).toBe("Buy online")
    expect(venn.words("Zone: Buy online + Buy in store")).toBe("41% buy both")
    expect(venn.problems()).toEqual([])
  })

  it("keeps the two-set diagram in its listed minimum when the wider form has no room", () => {
    const minimum = blockOf("venn")!.minimum.w
    const compact = drawn({}, minimum)
    expect(compact.box("Sets").w).toBeLessThanOrEqual(minimum)
    expect(compact.box("Sets").w).toBeLessThan(drawn({}).box("Sets").w)
    expect(compact.words("Zone: Buy online + Buy in store")).toBe("41% buy both")
    expect(compact.problems()).toEqual([])
  })

  it("sets three circles in a triangle, names the zones given in any order and leaves the rest blank", () => {
    const venn = drawn(three)
    expect(venn.box("Set: Need it").y).toBeLessThan(venn.box("Set: Do it well").y)
    expect(venn.words("Zone: Need it + Do it well + Rivals weak")).toBe("Sweet spot")
    expect(venn.words("Zone: Need it + Do it well")).toBeUndefined()
    expect(venn.problems()).toEqual([])
  })

  const refused = (props: object) => () => block("venn", props, { theme, size })

  it.each([
    ["one set", { sets: [{ name: "Alone" }] }, /statement or a list/],
    [
      "a set name past its circle",
      { sets: [{ name: "Customers who buy online" }, { name: "B" }], zones: [] },
      /needs \d+ px of width and its zone holds \d+ px.*fewer words/,
    ],
    ["four sets", { sets: ["A", "B", "C", "D"].map((name) => ({ name })) }, /options table or a scorecard/],
    ["a set named twice", { sets: [{ name: "A" }, { name: "A" }], zones: [] }, /named "A"/],
    ["a zone of one set", { zones: [{ in: "Buy online", says: "Only" }] }, /two or more of the sets/],
    ["a zone of an unknown set", { zones: [{ in: "Buy online + Phone", says: "Calls" }] }, /two or more of the sets/],
    [
      "long zone words",
      { zones: [{ in: "Buy online + Buy in store", says: "Most of our best customers" }] },
      /fewer words/,
    ],
    [
      "a side lens past its room",
      { ...three, zones: [{ in: "Need it + Do it well", says: "Crowded market" }] },
      /fewer words/,
    ],
  ])("refuses %s, naming the fix", (_, props, note) => {
    expect(refused(props)).toThrow(note)
  })
})

it.each([
  [
    "a set name past twelve characters",
    { sets: [{ name: "Buy it all online" }, { name: "Phone" }], zones: [] },
    { field: "sets", code: "block-words", note: /"Buy it all online" has 17 characters/ },
  ],
  [
    "zone words past fourteen characters",
    { zones: [{ in: "Buy online + Buy in store", says: "Most of our best" }] },
    { field: "zones", code: "block-words", note: /"Most of our best" has 16 characters/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("venn", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes", () => {
  expect(notedDraw("venn", {}).notes).toEqual([])
})
