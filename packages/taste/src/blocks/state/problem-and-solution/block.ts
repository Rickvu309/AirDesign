import {
  itemOrder,
  type ListMarker,
  advise,
  BlockPropertyError,
  choice,
  filled,
  type Item,
  items,
  keysOf,
  counts,
} from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ rows: 5, points: 7, actions: 3 })

type Pair = Item<"problem" | "solution">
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
    advise(
      "pairs",
      "block-count",
      `${String(pairs.length)} pairs are more than the ${String(rules.rows)} a slide reads well with. Merge points, or split them over two slides.`,
    )
  const rows = pairs.map(({ problem, solution }) => ({ problem: linesOf(problem), solution: linesOf(solution) }))
  const missing = rows.findIndex(({ problem, solution }) => problem.length === 0 || solution.length === 0)
  if (missing !== -1) refuse(`row ${String(missing + 1)} needs both its problem and the solution that answers it`)
  rows.forEach(({ problem, solution }, at) => {
    const n = String(at + 1)
    if (problem.length > 1)
      advise(
        `pairs.${String(at)}.problem`,
        "block-form",
        `row ${n} holds ${String(problem.length)} problems, and a row reads best with one. State its problem in one line, or give each problem its own row.`,
      )
    if (solution.length > rules.actions)
      advise(
        `pairs.${String(at)}.solution`,
        "block-count",
        `row ${n} answers its problem with ${String(solution.length)} actions, more than the ${String(rules.actions)} that read well beside it. Keep the ones that matter most.`,
      )
  })
  const actions = rows.reduce((total, { solution }) => total + solution.length, 0)
  if (actions > rules.points)
    advise(
      "pairs",
      "block-count",
      `the solution holds ${String(actions)} actions in all, and it reads best with ${String(rules.points)} or fewer. Cut the weakest, or split them over two slides.`,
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

const pairRow = (name: string, gap: `{${string}}`, children: readonly Child[]): LayoutFrame =>
  rowFrame(name, { sizing: { w: "fill", h: "hug" }, gap }, children)

export const problemAndSolution = defineBlock({
  name: "problem-and-solution",
  evidence: ["A problem and a proposed solution"],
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
    return columnFrame(
      "Problem and solution",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      [
        pairRow("Headings", gutter, [
          kit.part("header", { name: "Problem heading", text: problem }),
          kit.part("header", { name: "Solution heading", text: solution }),
        ]),
        ...rows.map((row, at) => {
          const key = keys[at]!
          const from = `Problem: ${key}`
          const to = `Solution: ${key}`
          return pairRow(`Pair: ${key}`, gutter, [
            pointOf(kit, from, row.problem, "default", marker),
            pointOf(kit, to, row.solution, "emphasised", marker),
            ...(connector === "arrow" ? [kit.part("arrow", { name: `Arrow: ${key}`, from, to })] : []),
          ])
        }),
      ],
    )
  },
})
