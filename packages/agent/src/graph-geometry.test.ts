import { describe, expect, it } from "vitest"

import type { OperationContext } from "./operation.js"
import { graphGeometry } from "./operations/graph-geometry.js"

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type End = { readonly layer: string; readonly side: "top" | "right" | "bottom" | "left"; readonly along: number }
type Line = {
  readonly from: End
  readonly to: End
  readonly route: string
  readonly lane?: number
  readonly labelAt?: number
}
type Plan = {
  readonly boxes: Readonly<Record<string, Rect>>
  readonly groups: Readonly<Record<string, Rect>>
  readonly titles: Readonly<Record<string, Rect>>
  readonly lines: readonly Line[]
}

const box = { x: 80, y: 200, w: 1760, h: 820 }
const label = { w: 120, h: 32 }

const refuse = (answer: { readonly fields: Readonly<Record<string, unknown>> }): never => {
  throw new Error(String(answer.fields["note"]))
}
const ask = (fields: Readonly<Record<string, unknown>>) =>
  graphGeometry.run({ refuse } as unknown as OperationContext, { box, ...fields }) as Plan
const sized = (id: string, w = 240, h = 120) => ({ id, w, h })
const spot = (plan: Plan, { layer, side, along }: End) => {
  const { x, y, w, h } = plan.boxes[layer] ?? plan.groups[layer]!
  if (side === "left" || side === "right") return { x: side === "left" ? x : x + w, y: y + h * along }
  return { x: x + w * along, y: side === "top" ? y : y + h }
}

describe("graphGeometry", () => {
  it("runs the path in one straight line through boxes of different sizes, and bends the rest around it", () => {
    const plan = ask({
      boxes: [sized("app", 200, 420), sized("api", 380, 120), sized("db", 160, 260), sized("log")],
      lines: [
        { from: "app", to: "api", label },
        { from: "api", to: "db", label },
        { from: "api", to: "log", label },
        { from: "db", to: "app", label },
      ],
      path: ["app", "api", "db"],
      direction: "right",
    })
    const ends = plan.lines.slice(0, 2).flatMap(({ from, to }) => [spot(plan, from).y, spot(plan, to).y])
    for (const y of ends) expect(y).toBeCloseTo(ends[0]!, 0)
    expect(plan.lines.slice(0, 2).every(({ lane }) => lane === undefined)).toBe(true)
    const back = [spot(plan, plan.lines[3]!.from).y, spot(plan, plan.lines[3]!.to).y]
    expect(back.every((y) => Math.abs(y - ends[0]!) < 12)).toBe(false)
  })

  it("keeps two boxes that talk both ways on two separate lines", () => {
    const plan = ask({
      boxes: [sized("app"), sized("api")],
      lines: [
        { from: "app", to: "api", label },
        { from: "api", to: "app", label },
      ],
    })
    const [there, back] = plan.lines.map(({ from }) => spot(plan, from).y) as [number, number]
    expect(Math.abs(there - back)).toBeGreaterThanOrEqual(12)
  })

  it("spreads the lines that leave one side of a box", () => {
    const plan = ask({
      boxes: [sized("bus", 200, 400), sized("a"), sized("b"), sized("c")],
      lines: ["a", "b", "c"].map((to) => ({ from: "bus", to })),
      direction: "right",
    })
    const leaving = plan.lines.map(({ from }) => spot(plan, from).y).toSorted((one, two) => one - two)
    expect(leaving[1]! - leaving[0]!).toBeGreaterThanOrEqual(12)
    expect(leaving[2]! - leaving[1]!).toBeGreaterThanOrEqual(12)
  })

  it("draws a group inside a group around its boxes, with room for each title", () => {
    const plan = ask({
      boxes: [sized("user"), sized("api"), sized("db")],
      groups: [
        { id: "private", holds: ["db"], title: { w: 200, h: 30 } },
        { id: "region", holds: ["api", "private"], title: { w: 260, h: 30 } },
      ],
      lines: [
        { from: "user", to: "api" },
        { from: "api", to: "db" },
      ],
    })
    const { region, private: inner } = plan.groups as { region: Rect; private: Rect }
    expect(inner.x > region.x && inner.y > region.y).toBe(true)
    expect(inner.x + inner.w < region.x + region.w && inner.y + inner.h < region.y + region.h).toBe(true)
    expect(plan.titles["private"]!.y + 30).toBeLessThan(plan.boxes["db"]!.y)
  })

  it("leaves boxes the caller placed where they are and answers with the lines", () => {
    const boxes = [
      { ...sized("app"), x: 100, y: 300 },
      { ...sized("api"), x: 900, y: 700 },
    ]
    const plan = ask({ boxes, lines: [{ from: "app", to: "api", label }] })
    expect(plan.boxes).toEqual({ app: { x: 100, y: 300, w: 240, h: 120 }, api: { x: 900, y: 700, w: 240, h: 120 } })
    expect(plan.lines).toHaveLength(1)
    expect(plan.lines[0]!.labelAt).toBeTypeOf("number")
  })

  it("routes a line around the title of a group beside the box it reaches", () => {
    const { titles, lines } = ask({
      boxes: [at("app", 100, 260, 90, 50), sized("job", 90, 50), at("log", 520, 440, 90, 50), sized("api", 90, 99)],
      groups: [
        { id: "inner", holds: ["job", "log"], title: { w: 120, h: 30 } },
        { id: "outer", holds: ["inner", "api"] },
      ],
      lines: [{ from: "app", to: "api", label }],
    })
    const { x, w } = titles["inner"]!
    const lane = lines[0]!.lane
    expect(lane === undefined || lines[0]!.to.side !== "right" || lane <= x || lane >= x + w).toBe(true)
  })

  it("answers the same input the same way", () => {
    const fields = {
      boxes: ["a", "b", "c", "d", "e"].map((id) => sized(id)),
      lines: [
        { from: "a", to: "b", label },
        { from: "a", to: "c" },
        { from: "c", to: "d" },
        { from: "d", to: "a", label },
        { from: "b", to: "e" },
      ],
    }
    expect(ask(fields)).toEqual(ask(fields))
  })
})

const at = (id: string, x: number, y: number, w = 240, h = 120) => ({ ...sized(id, w, h), x, y })

describe("a graph that cannot be drawn cleanly", () => {
  it.each([
    [
      "names the row that is too long and by how much",
      {
        boxes: ["a", "b", "c"].map((id) => sized(id, 700)),
        lines: [
          { from: "a", to: "b" },
          { from: "b", to: "c" },
        ],
        direction: "right",
      },
      /Take \d+ px off the width of a, b, c and the labels between them/,
    ],
    [
      "names the label that has no room between two fixed boxes",
      { boxes: [at("a", 100, 300), at("b", 400, 300)], lines: [{ from: "a", to: "b", label: { w: 1500, h: 700 } }] },
      /The line a to b cannot be drawn cleanly: its 1500 × 700 px label has no clear place/,
    ],
    [
      "names the box that walls a line off",
      {
        boxes: [at("a", 80, 200, 200, 820), at("wall", 400, 200, 300, 820), at("b", 900, 200, 200, 820)],
        lines: [{ from: "a", to: "b" }],
      },
      /The line a to b cannot be drawn cleanly: wall stands between a and b\. Move it/,
    ],
    [
      "names a path fixed boxes keep from running straight",
      { boxes: [at("a", 100, 200), at("b", 900, 800)], lines: [{ from: "a", to: "b" }], path: ["a", "b"] },
      /it is on the path, and nothing keeps it straight\. Line up a and b/,
    ],
    ["names two fixed boxes that overlap", { boxes: [at("a", 100, 300), at("b", 200, 350)] }, /a and b overlap/],
    ["names a box fixed outside the area", { boxes: [at("a", 0, 300)] }, /a leaves the box/],
    [
      "names a path step with no line",
      { boxes: [sized("a"), sized("b")], path: ["a", "b"] },
      /path goes a to b, but no line does/,
    ],
    [
      "names an end that is no box",
      { boxes: [sized("a")], lines: [{ from: "a", to: "z" }] },
      /names z, which is no box or group/,
    ],
    ["names a field it does not take", { boxes: [{ ...sized("a"), color: "red" }] }, /boxes\[0\] takes no color/],
    [
      "refuses a line from a box to its own group",
      { boxes: [sized("a"), sized("b")], groups: [{ id: "g", holds: ["a"] }], lines: [{ from: "a", to: "g" }] },
      /never leaves the group/,
    ],
    [
      "refuses more boxes than a picture holds",
      { boxes: Array.from({ length: 25 }, (_, id) => sized(String(id))) },
      /at most 16/,
    ],
  ])("%s", (_, fields, note) => {
    expect(() => ask(fields)).toThrow(note)
  })
})
