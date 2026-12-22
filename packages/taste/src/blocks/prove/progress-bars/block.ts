import { advise, BlockPropertyError, focusIn, type Goal, goals, text, keysOf, counts } from "../../../tree/index.js"
import { columnFrame, gridFrame, noPadding, type Child, type LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import {
  digitsOf,
  focusMeaning,
  shown,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ most: 7 })
const columns = [
  { fr: "{layout.region.progressBars.nameShare}" },
  { fr: "{layout.region.progressBars.trackShare}" },
  { fr: "{layout.region.progressBars.wordsShare}" },
] as const
const rowLayout = { sizing: { w: "fill", h: "hug" }, columns, rows: ["hug"], gap: "{space.350}" } as const
const noFigure = "No data yet"

const shareOf = ({ value, target }: Goal) => (value === null ? 0 : Math.min(1, Math.max(0, value / target)))

function targetWords({ value, target, period }: Goal, printed: string): string {
  if (value !== null && value > target) return `${printed} target exceeded`
  return period === "" ? `${printed} target` : `${printed} target ${period}`
}

function cell(
  name: string,
  col: number,
  align: "top-left" | "top-right",
  children: readonly Child[],
  above = 0,
): LayoutFrame {
  return columnFrame(
    name,
    {
      cell: { row: 0, col },
      sizing: { w: "fill", h: "fill" },
      gap: "{space.050}",
      align,
      padding: { ...noPadding, t: above },
    },
    children,
  )
}

function headerOf(title: string, subtitle: string, kit: Kit): readonly Child[] {
  if (title === "" && subtitle === "") return []
  return [
    columnFrame("Header", { sizing: { w: "fill", h: "hug" }, padding: { ...noPadding, b: "{space.100}" } }, [
      ...(title === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
      ...(subtitle === "" ? [] : [kit.part("caption", { name: "Subtitle", text: subtitle })]),
    ]),
  ]
}

export const progressBars = defineBlock({
  name: "progress-bars",
  evidence: ["Several headline figures or status measures"],
  purpose: "Show how far along several goals are.",
  guidance:
    'Give every goal a target on the same kind of measure and the period it is due in, such as "by 2030". Leave value null while there is no figure yet. Set focus to the goal the title is about.',
  layout: "plot",
  minimum: { w: "{sizing.progressBars.minimum.w}" },
  props: {
    title: text("Renewable power is close to target; materials are far behind", titleMeaning),
    subtitle: text("Progress against the group's published targets, group-wide, end of FY26", subtitleMeaning),
    goals: goals(
      [
        { goal: "Sustainable materials in net merchandise value", period: "by 2030", value: 14, target: 60 },
        { goal: "Suppliers audited on labour standards", period: "by 2028", value: 68, target: 100 },
        { goal: "Packaging reusable or recyclable", period: "by 2030", value: 41, target: 95 },
        { goal: "Own operations on renewable power", period: "by 2027", value: 72, target: 90 },
      ],
      { min: 1, max: 24 },
    ),
    focus: text("", focusMeaning),
    suffix: text("%", suffixMeaning),
  },
  variants: [],
  build: ({ title, subtitle, goals: given, focus, suffix }, kit) => {
    if (given.length > rules.most)
      advise(
        "goals",
        "block-count",
        `${String(given.length)} goals are more than the ${String(rules.most)} that read well at once. Group them under named headings on a slide each, or move them to a table with a status column.`,
      )
    const unmeasured = given.find(({ target }) => !(target > 0))
    if (unmeasured !== undefined)
      throw new BlockPropertyError(
        "goals",
        `progress-bars: ${JSON.stringify(unmeasured.goal)} has no target above zero. Every goal needs a numeric target on the same kind of measure; qualitative status goes to a table with a status column, and a single figure to the kpi block.`,
      )
    focusIn(
      "progress-bars",
      focus,
      given.map(({ goal }) => goal),
    )
    const digits = digitsOf(given.flatMap(({ value, target }) => [value, target]))
    const dim = (goal: string) => focus !== "" && goal !== focus
    const keys = keysOf(given.map(({ goal }) => goal))
    const barHeight = kit.number("{part.progress-bar.height.small}")
    const rowOf = (each: Goal, at: number): LayoutFrame => {
      const key = keys[at]!
      const faded = dim(each.goal)
      const value = each.value === null ? noFigure : shown(each.value, digits, suffix)
      const aboveBar = Math.max(0, (kit.labelSize(value, "caption").h - barHeight) / 2)
      return gridFrame(`Goal: ${key}`, rowLayout, [
        cell("Name", 0, "top-right", [
          kit.part("label", {
            name: `Name: ${key}`,
            text: each.goal,
            size: "body2",
            align: "right",
            emphasis: faded ? "muted" : "default",
          }),
        ]),
        cell(
          "Track",
          1,
          "top-left",
          [
            kit.part("progress-bar", {
              name: `Bar: ${key}`,
              share: shareOf(each),
              emphasis: faded ? "muted" : "emphasised",
              size: "small",
            }),
          ],
          aboveBar,
        ),
        cell("Words", 2, "top-left", [
          kit.part("value-label", {
            name: `Value: ${key}`,
            text: value,
            emphasis: faded || each.value === null ? "muted" : "emphasised",
            side: "none",
          }),
          kit.part("threshold-label", {
            name: `Target: ${key}`,
            text: targetWords(each, shown(each.target, digits, suffix)),
            side: "none",
          }),
        ]),
      ])
    }
    const scale = gridFrame("Scale", rowLayout, [
      cell("Track heading", 1, "top-left", [
        kit.part("label", { name: "Scale label", text: "Share of target", size: "small", emphasis: "muted" }),
      ]),
      cell("Words heading", 2, "top-left", [
        kit.part("label", { name: "Actual label", text: "Actual", size: "small", emphasis: "muted" }),
      ]),
    ])
    return columnFrame(
      "Progress bars",
      {
        box: {
          x: "{layout.margin.side}",
          y: "{layout.region.body.y}",
          w: "{layout.region.body.w}",
          h: 0,
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        gap: "{space.100}",
      },
      [...headerOf(title, subtitle, kit), scale, ...given.map(rowOf)],
    )
  },
  advice: "Show the goals that carry the message here, or move them all to a table with a status column.",
})
