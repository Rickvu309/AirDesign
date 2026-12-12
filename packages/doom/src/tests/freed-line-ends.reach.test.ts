import { expect, it } from "vitest"
import { doomFromTree, freedTops } from "../history/index.js"
import type { NodeId } from "../model/index.js"
import { block, plainTheme, spot } from "../testing/doom-fixtures-art.js"

const joined = (from: string, to: string) => ({
  type: "shape" as const,
  name: `${from}-${to}`,
  props: (ids: Readonly<Record<string, NodeId>>) => ({
    box: spot(0, 0, 10, 10),
    geometry: {
      kind: "line" as const,
      start: { node: ids[from]!, site: "c" as const },
      end: { node: ids[to]!, site: "t" as const },
      route: "elbow" as const,
      arrows: ["none", "arrow"] as const,
    },
  }),
})

const planted = doomFromTree({
  theme: plainTheme,
  slides: [
    {
      children: [
        block("hub", 80, 80),
        block("a", 100, 50),
        block("b", 100, 50),
        block("alone", 100, 50),
        {
          type: "frame",
          name: "group",
          props: { box: spot(300, 300, 400, 200), sizing: { w: "hug", h: "hug" } },
          children: [block("inside", 100, 50), block("beside", 100, 50)],
        },
        joined("hub", "a"),
        joined("hub", "b"),
        joined("hub", "inside"),
      ],
    },
  ],
})
const { doom, ids } = planted
const slide = planted.slides[0]!
const reached = (...names: string[]) =>
  [
    ...freedTops(
      doom,
      slide,
      names.map((name) => ids[name]!),
    ),
  ].sort()
const named = (...names: string[]) => names.map((name) => ids[name]!).sort()

it("reaches the lines that end in what leaves and those lines' ends, and not the other lines of a shared end", () => {
  expect(reached("a")).toEqual(named("a", "hub-a", "hub"))
  expect(reached("a", "b")).toEqual(named("a", "b", "hub-a", "hub-b", "hub"))
})

it("reaches nothing when what leaves holds no line's end, and leaves out a line that leaves itself", () => {
  expect(reached("alone")).toEqual([])
  expect(reached("beside")).toEqual([])
  expect(reached("hub-a")).toEqual([])
})

it("follows the ends held inside a layer that leaves, reaching the group that holds the end as one unit", () => {
  expect(reached("group")).toEqual(named("group", "hub-inside", "hub"))
  expect(reached("inside")).toEqual(named("group", "hub-inside", "hub"))
})
