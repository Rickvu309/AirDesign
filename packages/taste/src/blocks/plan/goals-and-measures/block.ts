import { advise, BlockPropertyError, filled, type Item, items, keysOf, counts, text } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, gridFrame, noPadding, rowFrame } from "../../../tree/index.js"
import type { states } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { type Grid, ruledRows, stacked, underRule } from "../../../families/tables/index.js"

type Measure = Item<"goal" | "measure" | "baseline" | "target" | "progress" | "status">

const goalRules = { ...counts({ fewest: 2, most: 5, measuresEach: 3, rows: 8 }), whole: fixedFacts.percentPerWhole }
const reporting = {
  goal: "{layout.region.goalsAndMeasures.reporting.goalShare}",
  measure: "{layout.region.goalsAndMeasures.reporting.measureShare}",
  baseline: "{layout.region.goalsAndMeasures.reporting.baselineShare}",
  target: "{layout.region.goalsAndMeasures.reporting.targetShare}",
  progress: "{layout.region.goalsAndMeasures.reporting.progressShare}",
  status: "{layout.region.goalsAndMeasures.reporting.statusShare}",
} as const
const setting = {
  goal: "{layout.region.goalsAndMeasures.setting.goalShare}",
  measure: "{layout.region.goalsAndMeasures.setting.measureShare}",
  baseline: "{layout.region.goalsAndMeasures.setting.baselineShare}",
  target: "{layout.region.goalsAndMeasures.setting.targetShare}",
} as const
const statuses: Readonly<Record<string, (typeof states)[number]>> = {
  "On track": "positive",
  "At risk": "caution",
  Behind: "negative",
}
const statusWords = Object.keys(statuses)
const percent = /^(\d{1,3}(?:\.\d+)?)\s*%?$/u
const gutter = "{space.200}"
const band = "{space.150}"
const valueBox = { x: 0, y: 0, w: "{sizing.percent}", h: 0, rotation: 0, flipH: false, flipV: false } as const
const bodyBox = { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false } as const

const advice = "Keep the main measure for each goal on this slide and move the rest to a backup slide."

type Column = keyof typeof reporting

const figures: readonly Column[] = ["baseline", "target"]
const alignOf = (column: Column) => (figures.includes(column) ? "end" : "start")

function progressOf(measure: Measure): number | undefined {
  const said = measure.progress.trim()
  if (said === "") return undefined
  const found = percent.exec(said)
  const value = found === null ? Number.NaN : Number(found[1])
  if (!(value >= 0 && value <= goalRules.whole))
    throw new BlockPropertyError(
      "measures",
      `goals-and-measures: give the progress of ${JSON.stringify(measure.measure)} as the share of the way from its baseline to its target, 0 to 100, not ${JSON.stringify(said)}.`,
    )
  return value
}

function statusOf(measure: Measure): string {
  const said = measure.status.trim()
  if (said === "") return ""
  const status = statusWords.find((each) => each.toLowerCase() === said.toLowerCase())
  if (status === undefined)
    throw new BlockPropertyError(
      "measures",
      `goals-and-measures: give the status of ${JSON.stringify(measure.measure)} as On track, At risk or Behind, or leave it empty, not ${JSON.stringify(said)}.`,
    )
  return status
}

function goalsOf(measures: readonly Measure[]) {
  const goals: { goal: string; measures: Measure[] }[] = []
  for (const measure of measures) {
    const last = goals.at(-1)
    if (last !== undefined && last.goal === measure.goal) last.measures.push(measure)
    else goals.push({ goal: measure.goal, measures: [measure] })
  }
  const names = goals.map(({ goal }) => goal)
  const repeated = names.find((name, at) => names.indexOf(name) !== at)
  if (repeated !== undefined)
    advise(
      "measures",
      "block-form",
      `the goal ${JSON.stringify(repeated)} appears in more than one place, so it is named again each time. List its measures together.`,
    )
  const empty = measures.find(({ goal, measure }) => goal.trim() === "" || measure.trim() === "")
  if (empty !== undefined)
    throw new BlockPropertyError(
      "measures",
      "goals-and-measures: name every goal and every measure. A goal without a measure is a statement or a takeaway.",
    )
  const untargeted = measures.find(({ target }) => target.trim() === "")
  if (untargeted !== undefined)
    throw new BlockPropertyError(
      "measures",
      `goals-and-measures: give ${JSON.stringify(untargeted.measure)} a target. For headline figures alone use the kpi block.`,
    )
  if (goals.length < goalRules.fewest)
    advise("measures", "block-form", "One goal with its measures reads better as progress bars or a kpi.")
  if (goals.length > goalRules.most)
    advise(
      "measures",
      "block-count",
      `${String(goals.length)} goals are more than the ${String(goalRules.most)} that read well. Keep the goals that matter most and move the rest to a backup slide.`,
    )
  for (const { goal, measures: own } of goals)
    if (own.length > goalRules.measuresEach)
      advise(
        "measures",
        "block-count",
        `${JSON.stringify(goal)} has ${String(own.length)} measures, more than the ${String(goalRules.measuresEach)} that read well for one goal. ${advice}`,
      )
  if (measures.length > goalRules.rows)
    advise(
      "measures",
      "block-count",
      `${String(measures.length)} measures are more than the ${String(goalRules.rows)} that read well in one table. ${advice}`,
    )
  return goals
}

export const goalsAndMeasures = defineBlock({
  name: "goals-and-measures",
  evidence: ["Success measures or hypotheses under test"],
  purpose: "Say what success means and how far along it is.",
  guidance:
    "One row per measure: its goal, the measure as a quantity with its unit, its baseline, its target by the year in by, and, when reporting, its progress as the share of the way from baseline to target (0 to 100) and its status On track, At risk or Behind. Measures of one goal sit together and the goal is named once. Name each goal as an outcome. Leave progress and status empty on every measure to set goals; leave a baseline, progress or status empty while it is not known and its cell stays empty; a baseline column no measure fills is left out. Two to five goals, at most three measures each and eight in all. For headline figures alone use kpi, to rate items on shared criteria use the scorecard, and for progress without baselines use progress bars.",
  layout: "grid",
  minimum: { w: "{sizing.goalsAndMeasures.minimum.w}" },
  props: {
    title: text("", "the finding above the table, or leave empty to summarize the status of the measures"),
    by: filled("2027", "the year or date every target is due by, such as 2027 or Q4 2026"),
    measures: items(
      ["goal", "measure", "baseline", "target", "progress", "status"],
      [
        {
          goal: "Faster delivery",
          measure: "Orders delivered in two days, %",
          baseline: "38%",
          target: "80%",
          progress: "55",
          status: "On track",
        },
        {
          goal: "Faster delivery",
          measure: "Average delivery time, days",
          baseline: "4.2",
          target: "2.0",
          progress: "41",
          status: "At risk",
        },
        {
          goal: "Lower costs",
          measure: "Cost to serve, % of sales",
          baseline: "12%",
          target: "9%",
          progress: "22",
          status: "Behind",
        },
        {
          goal: "Happier crews",
          measure: "Crew rating, out of 10",
          baseline: "6.1",
          target: "7.5",
          progress: "64",
          status: "On track",
        },
        {
          goal: "Happier crews",
          measure: "Crews staying a full year, %",
          baseline: "58%",
          target: "75%",
          progress: "35",
          status: "At risk",
        },
      ],
      { min: 1, max: 24 },
    ),
  },
  variants: [],
  build: ({ title, by, measures }, kit) => {
    const goals = goalsOf(measures)
    const reported = measures.some(({ progress, status }) => progress.trim() !== "" || status.trim() !== "")
    const based = measures.some(({ baseline }) => baseline.trim() !== "")
    const looked: Readonly<Partial<Record<Column, `{${string}}`>>> = reported ? reporting : setting
    const shares: Readonly<Partial<Record<Column, number>>> = Object.fromEntries(
      (Object.keys(looked) as Column[])
        .filter((column) => based || column !== "baseline")
        .map((column) => [
          column,
          kit.number(looked[column]!) + (!based && column === "measure" ? kit.number(looked.baseline!) : 0),
        ]),
    )
    const columns = (Object.keys(shares) as Column[]).filter((column) => shares[column] !== undefined)
    const heads: Readonly<Record<Column, string>> = {
      goal: "Goal",
      measure: "Measure",
      baseline: "Baseline",
      target: `Target ${by.trim()}`,
      progress: "Progress to target",
      status: "Status",
    }
    const [, ...inner] = columns
    const innerShares = inner.map((column) => shares[column]!)
    const holder = (column: Column, at: number, kind: "head" | "body", children: readonly Child[]): Child =>
      columnFrame(
        heads[column],
        {
          cell: {
            row: at,
            col: kind === "head" || column === "goal" ? columns.indexOf(column) : inner.indexOf(column),
          },
          sizing: { w: "fill", h: "fill" },
          padding: {
            t: kind === "head" ? 0 : band,
            r: column === columns.at(-1) ? 0 : gutter,
            b: band,
            l: column === "progress" || column === "status" ? gutter : 0,
          },
          align: kind === "head" ? "bottom-left" : "top-left",
        },
        children,
      )
    const said = (words: string, column: Column = "measure") =>
      words.trim() === "" ? [] : [kit.part("cell", { name: "Words", text: words.trim(), align: alignOf(column) })]
    const inline = (name: string, children: readonly Child[]): readonly Child[] => [
      rowFrame(name, { sizing: { w: "fill", h: "hug" }, gap: "{space.150}", align: "center-left" }, children),
    ]
    const progress = (measure: Measure): readonly Child[] => {
      const value = progressOf(measure)
      if (value === undefined) return []
      return inline("Track", [
        kit.part("progress-bar", { name: "Bar", share: value / goalRules.whole, emphasis: "emphasised", size: "thin" }),
        kit.part(
          "value-label",
          { name: "Value", text: `${String(Math.round(value))}%`, table: "body", align: "right" },
          { box: valueBox, sizing: { w: "fixed", h: "hug" } },
        ),
      ])
    }
    const status = (measure: Measure): readonly Child[] => {
      const word = statusOf(measure)
      if (word === "") return []
      return inline("State", [
        kit.part("status-mark", { name: "Mark", state: statuses[word] }),
        kit.part("cell", { name: "Words", text: word }),
      ])
    }
    const entries: Readonly<Record<Exclude<Column, "goal">, (measure: Measure) => readonly Child[]>> = {
      measure: (measure) => said(measure.measure),
      baseline: (measure) => said(measure.baseline, "baseline"),
      target: (measure) => said(measure.target, "target"),
      progress,
      status,
    }
    const measureKeys = keysOf(measures.map(({ measure }) => measure))
    let at = 0
    const rowOf = (goal: (typeof goals)[number]): readonly Child[] => [
      holder("goal", 0, "body", [kit.part("label", { name: "Words", text: goal.goal, table: "body", weight: "bold" })]),
      gridFrame(
        "Measures",
        {
          cell: { row: 0, col: 1 },
          sizing: { w: "fill", h: "hug" },
          columns: innerShares.map((fr) => ({ fr })),
          rows: goal.measures.map(() => "hug" as const),
        },
        goal.measures.flatMap((measure, row) => {
          const key = measureKeys[at++]!
          return inner.map((column) => ({
            ...(holder(
              column as Exclude<Column, "goal">,
              row,
              "body",
              entries[column as Exclude<Column, "goal">](measure),
            ) as LayoutFrame),
            name: `${heads[column]}: ${key}`,
          }))
        }),
      ),
    ]
    const grid: Grid = (kind) => ({
      sizing: { w: "fill", h: "hug" },
      layout: {
        mode: "grid",
        columns:
          kind === "head"
            ? columns.map((column) => ({ fr: shares[column]! }))
            : [{ fr: shares.goal! }, { fr: innerShares.reduce((sum, share) => sum + share, 0) }],
        rows: ["hug"],
        gap: 0,
        padding: underRule(kind),
      },
    })
    const attention = measures.filter((measure) => {
      const status = statusOf(measure)
      return status === "At risk" || status === "Behind"
    }).length
    const headline =
      title.trim() ||
      (attention === 0
        ? `Goals and measures for ${by.trim()}`
        : `${String(attention)} of ${String(measures.length)} ${attention === 1 ? "measures needs" : "measures need"} attention`)
    const root: LayoutFrame = {
      type: "frame",
      name: "Goals",
      props: { box: bodyBox, sizing: { w: "fixed", h: "hug" }, layout: stacked },
      children: [
        columnFrame("Headline", { sizing: { w: "fill", h: "hug" }, padding: { ...noPadding, b: "{space.250}" } }, [
          kit.part("header", { name: "Title", text: headline, size: "small" }),
        ]),
        ...ruledRows(kit, {
          header: columns.map((column) =>
            holder(column, 0, "head", [
              kit.part("cell", { name: "Name", text: heads[column], role: "head", align: alignOf(column) }),
            ]),
          ),
          body: goals.map(rowOf),
          rowNames: keysOf(goals.map(({ goal }) => goal)).map((key) => `Goal: ${key}`),
          total: false,
          grid,
        }),
      ],
    }
    return root
  },
  advice,
})
