import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object) {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block("fishbone", props, { theme, size })] }] })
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

const late = {
  effect: "Why did 12% of repairs miss the two-hour window?",
  categories: [
    { name: "People", causes: "Too few night engineers" },
    { name: "Parts", causes: "Vans stocked weekly\nWrong part ordered" },
    { name: "Routing", causes: "Jobs sent across the city" },
    { name: "Tools", causes: "" },
    { name: "Customers", causes: "Nobody home at the slot" },
  ],
  note: "Possible causes, untested",
}

describe("fishbone", () => {
  it("runs one spine to the effect at its head, with bones above and below that slant toward it", () => {
    const fish = drawn(late)
    const head = fish.box("Effect")!
    const spine = fish.box("Spine")!
    expect(spine.x + spine.w).toBeLessThanOrEqual(head.x)
    for (const [name, above] of [
      ["People", true],
      ["Parts", true],
      ["Routing", true],
      ["Tools", false],
      ["Customers", false],
    ] as const) {
      const box = fish.box(`Category: ${name}`)!
      const bone = fish.box(`Bone: ${name}`)!
      expect(box.y < head.y).toBe(above)
      expect(bone.x + bone.w).toBeGreaterThan(box.x + box.w / 2)
    }
    expect(fish.problems()).toEqual([])
  })

  it("writes each cause on its own category's side, and None found where none was found", () => {
    const fish = drawn(late)
    expect(fish.words("Cause: Parts: Wrong part ordered")).toBe("Wrong part ordered")
    expect(fish.words("Cause: Tools: None found")).toBe("None found")
    expect(fish.box("Causes: Parts")!.x).toBeGreaterThan(fish.box("Category: Parts")!.x)
    expect(fish.words("Note words")).toBe("Possible causes, untested")
  })

  it("draws its default without a problem", () => {
    expect(drawn({}).problems()).toEqual([])
  })

  const refused = (props: object) => () => block("fishbone", props, { theme, size })
  const named = (count: number) =>
    Array.from({ length: count }, (_, at) => ({ name: `Group ${String(at + 1)}`, causes: "A cause" }))

  it.each([
    ["no effect", { effect: " " }, /state the effect/],
    [
      "a category named twice",
      { categories: [...named(2), { name: "Group 1", causes: "" }] },
      /two categories are named/,
    ],
  ])("refuses %s, naming the fix", (_, props, note) => {
    expect(refused({ ...late, ...props })).toThrow(note)
  })
})

it.each([
  [
    "two categories",
    { categories: Array.from({ length: 2 }, (_, at) => ({ name: `Item ${String(at + 1)}`, causes: "A cause" })) },
    { field: "categories", code: "block-count", note: /thin fishbone/ },
  ],
  [
    "seven categories",
    { categories: Array.from({ length: 7 }, (_, at) => ({ name: `Item ${String(at + 1)}`, causes: "A cause" })) },
    { field: "categories", code: "block-count", note: /7 categories are more than the 6 .* Merge neighbouring/ },
  ],
  [
    "five causes on a bone",
    { categories: Array.from({ length: 3 }, (_, at) => ({ name: `Item ${String(at + 1)}`, causes: "A\nB\nC\nD\nE" })) },
    { field: "categories", code: "block-count", note: /5 causes in "Item 1" are more than the 4/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("fishbone", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("fishbone", {}).notes).toEqual([])
  expect(
    notedDraw("fishbone", {
      categories: Array.from({ length: 4 }, (_, at) => ({
        name: `Item ${String(at + 1)}`,
        causes: "A\nB\nC\nD\nE\nF\nG\nH\nI\nJ",
      })),
    }).refused,
  ).toMatch(/^box: .*px/)
})
