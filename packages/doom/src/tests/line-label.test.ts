import { describe, expect, it } from "vitest"
import { layoutProblems, resolveSlide } from "../index.js"
import { type TreeNode, doomFromTree } from "../history/doom-tree.js"
import type { Geometry } from "../model/geometry.js"
import type { Resolved } from "../model/resolved.js"
import { advance, label, lineHeight, measure, plainTheme, spot, words } from "../testing/doom-fixtures-art.js"
import { rules } from "../testing/problem-rules.js"

type Line = Extract<Geometry, { kind: "line" }>

const pad = 4

const joined = (chars: string, own: Partial<Line> = {}, name = "A to B", ends = ["A", "B"] as const): TreeNode => ({
  type: "shape",
  name,
  props: (ids) => ({
    box: spot(0, 0, 1, 1),
    strokes: [{ kind: "solid", color: { var: "text2" } }],
    stroke: { weight: 3, align: "center", dash: "solid" },
    geometry: {
      kind: "line",
      start: { node: ids[ends[0]]!, site: "r" },
      end: { node: ids[ends[1]]!, site: "l" },
      route: "straight",
      arrows: ["none", "triangle"],
      ...own,
    },
    ...(chars === "" ? {} : { text: words(chars, { resize: "widthAndHeight", style: "body" }) }),
  }),
})

function drawn(children: readonly TreeNode[]) {
  const grown = doomFromTree({ theme: plainTheme, slides: [{ children }] })
  const slide = grown.slides[0]!
  const nodes = resolveSlide(grown.doom, slide, measure)
  const named = (name: string): Resolved => nodes.find((node) => node.id === grown.ids[name])!
  const problems = layoutProblems(grown.doom, [slide], measure, rules)
  return { named, problems, ids: grown.ids }
}

const fixed = { resize: "fixed" } as const
const pair = [
  label("A", "A", { box: spot(0, 0, 200, 100) }, fixed),
  label("B", "B", { box: spot(600, 0, 200, 100) }, fixed),
]

const plateOn = (node: Resolved) => {
  if (node.geometry?.kind !== "line" || node.geometry.label === undefined) throw new Error("no label")
  const { label } = node.geometry
  return { ...label, x: label.x + node.box.x, y: label.y + node.box.y }
}

describe("a line's label", () => {
  it("slides a label away from its own arrowhead", () => {
    const result = drawn([pair[0]!, label("B", "B", { box: spot(280, 0, 200, 100) }, fixed), joined("Reads")])
    expect(result.problems).toEqual([])
    expect(plateOn(result.named("A to B")).x).toBeLessThan(208.5)
  })

  it.each([false, true])("slides a label clear of a neighbouring arrowhead with nested=%s", (nested) => {
    const neighbour = joined(
      "",
      {
        start: { x: 400, y: 120 },
        end: { x: 400, y: 50 },
      },
      "Neighbour",
    )
    const obstacle: TreeNode = nested
      ? { type: "frame", name: "Frame", props: { box: spot(0, 0, 800, 150) }, children: [neighbour] }
      : neighbour
    const result = drawn([...pair, joined("Reads"), obstacle])
    expect(result.problems).toEqual([])
    expect(plateOn(result.named("A to B")).x).not.toBe(368.5)
  })

  it("sits halfway along the route on a plate that hugs its words", () => {
    const line = drawn([...pair, joined("Reads")]).named("A to B")
    const plate = plateOn(line)
    expect(plate).toEqual({
      x: 400 - (5 * advance + 2 * pad) / 2,
      y: 50 - (lineHeight + 2 * pad) / 2,
      w: 5 * advance + 2 * pad,
      h: lineHeight + 2 * pad,
    })
    const words = line.text!.lines[0]!
    expect(words.x + line.box.x).toBeCloseTo(plate.x + pad)
    expect(words.y + line.box.y).toBeCloseTo(plate.y + pad)
    expect(words.runs.map((run) => run.text).join("")).toBe("Reads")
  })

  it("moves along the route to where labelAt says", () => {
    const plate = plateOn(drawn([...pair, joined("Reads", { labelAt: 0.25 })]).named("A to B"))
    expect(plate.x + plate.w / 2).toBeCloseTo(300)
  })

  it("measures the way along an elbow by its length", () => {
    const corner = [
      label("A", "A", { box: spot(0, 0, 200, 100) }, fixed),
      label("B", "B", { box: spot(700, 500, 200, 100) }, fixed),
    ]
    const line = drawn([
      ...corner,
      joined("Reads", { route: "elbow", channels: [{ axis: "x", at: 400 }] }, "A to B", ["A", "B"]),
    ]).named("A to B")
    const plate = plateOn(line)
    expect({ x: plate.x + plate.w / 2, y: plate.y + plate.h / 2 }).toEqual({ x: 400, y: 350 })
  })

  it("stays off a line with no words", () => {
    const line = drawn([...pair, joined("")]).named("A to B")
    expect(line.geometry?.kind === "line" && line.geometry.label).toBeUndefined()
    expect(line.text).toBeNull()
  })

  it("is a problem when another line runs through its words, and its own line never is", () => {
    const crossing: TreeNode = {
      type: "shape",
      name: "Across",
      props: {
        box: spot(0, 0, 1, 1),
        strokes: [{ kind: "solid", color: { var: "text2" } }],
        stroke: { weight: 3, align: "center", dash: "solid" },
        geometry: {
          kind: "line",
          start: { x: 400, y: 0 },
          end: { x: 400, y: 100 },
          route: "straight",
          arrows: ["none", "none"],
        } satisfies Line,
      },
    }
    const alone = drawn([...pair, joined("Reads")])
    expect(alone.problems).toEqual([])
    const crossed = drawn([...pair, joined("Reads"), crossing])
    expect(crossed.problems).toEqual([
      { code: "line-crosses-text", node: crossed.ids["A to B"], with: crossed.ids.Across },
    ])
  })
})
