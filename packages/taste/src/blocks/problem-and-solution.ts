import {
  itemOrder,
  type ListMarker,
  BlockPropertyError,
  choice,
  filled,
  type Item,
  items,
  keysOf,
  counts,
} from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ rows: 5, points: 7, actions: 3 })

type Pair = Item<"problem" | "solution">

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const gutters = { arrow: "{space.1600}", none: "{gap.section}" } as const
const connectors = ["arrow", "none"] as const

const refuse = (note: string): never => {
  throw new BlockPropertyError("pairs", `problem-and-solution: ${note}`)
}

const linesOf = (said: string) =>
  said
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")

function checkPairs(pairs: readonly Pair[]) {
  if (pairs.length === 0) refuse("give at least one problem with its solution")
  if (pairs.length > rules.rows)
    refuse(
      `pair at most ${String(rules.rows)} problems with their solutions, not ${String(pairs.length)}: merge points, or split over two slides`,
    )
  const rows = pairs.map(({ problem, solution }) => ({ problem: linesOf(problem), solution: linesOf(solution) }))
  const missing = rows.findIndex(({ problem, solution }) => problem.length === 0 || solution.length === 0)
  if (missing !== -1) refuse(`row ${String(missing + 1)} needs both its problem and the solution that answers it`)
  const crowded = rows.findIndex(({ problem, solution }) => problem.length > 1 || solution.length > rules.actions)
  if (crowded !== -1)
    refuse(
      `row ${String(crowded + 1)}: state its problem in one line and answer it in at most ${String(rules.actions)} actions, one a line`,
    )
  const actions = rows.reduce((total, { solution }) => total + solution.length, 0)
  if (actions > rules.points)
    refuse(
      `the solution holds ${String(actions)} actions; keep it to ${String(rules.points)} or fewer, or split over two slides`,
    )
  return rows
}

function pointOf(
  kit: Kit,
  name: string,
  lines: readonly string[],
  emphasis: "default" | "emphasised",
  marker: ListMarker,
): Child {
  const said = lines.join("\n")
  return kit.part(
    "card",
    { name, emphasis },
    {
      sizing: { w: "fill", h: "fill" },
      layout: {
        mode: "column",
        gap: 0,
        padding: { t: "{inset.card}", r: "{inset.card}", b: "{inset.card}", l: "{inset.card}" },
        align: "top-left",
      },
      children: [
        lines.length === 1
          ? kit.part("label", { name: "Point", text: said })
          : kit.part("list-item", { name: "Point", text: said, marker }),
      ],
    },
  )
}

const rowFrame = (name: string, gap: `{${string}}`, children: readonly Child[]): LayoutFrame => ({
  type: "frame",
  name,
  props: {
    sizing: { w: "fill", h: "hug" },
    layout: { mode: "row", gap, padding: flat, align: "top-left" },
  },
  children,
})

export const problemAndSolution = defineBlock({
  name: "problem-and-solution",
  need: "state",
  purpose: "Frame what is being solved, the problem against its solution.",
  guidance:
    "Give each problem with specifics (who, how much, how often) and the solution that answers it, one pair a row. Use arrow for a move from today to the answer, none for findings set against recommendations.",
  layout: "grid",
  minimum: { w: "{sizing.problemAndSolution.minimum.w}" },
  props: {
    problem: filled("The problem"),
    solution: filled("Our solution"),
    pairs: items(
      ["problem", "solution"],
      [
        {
          problem: "Callers wait 14 minutes at peak hours",
          solution: "Call-backs replace the queue at peak hours",
        },
        {
          problem: "31% of calls repeat a question on a bill",
          solution: "A bill explainer answers the top questions",
        },
        {
          problem: "Agents re-key every case into three systems",
          solution: "One case screen updates all three systems",
        },
      ],
      { min: 0, max: 16 },
    ),
    connector: choice(connectors, "arrow"),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ problem, solution, pairs, connector, marker }, kit) => {
    const rows = checkPairs(pairs)
    const gutter = gutters[connector]
    const keys = keysOf(pairs.map(({ problem }) => problem))
    return {
      type: "frame",
      name: "Problem and solution",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
      },
      children: [
        rowFrame("Headings", gutter, [
          kit.part("header", { name: "Problem heading", text: problem }),
          kit.part("header", { name: "Solution heading", text: solution }),
        ]),
        ...rows.map((row, at) => {
          const key = keys[at]!
          const from = `Problem: ${key}`
          const to = `Solution: ${key}`
          return rowFrame(`Pair: ${key}`, gutter, [
            pointOf(kit, from, row.problem, "default", marker),
            pointOf(kit, to, row.solution, "emphasised", marker),
            ...(connector === "arrow" ? [kit.part("arrow", { name: `Arrow: ${key}`, from, to })] : []),
          ])
        }),
      ],
    }
  },
})
