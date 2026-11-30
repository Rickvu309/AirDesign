import type { Theme, TreeNode, Variables } from "@airdesign/doom"
import { BlockPropertyError, blockRules, focusIn, type Goal, goals, text, keysOf } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/definition.js"
import { digitsOf, focusMeaning, shown, subtitleMeaning, suffixMeaning, titleMeaning } from "./chart.js"
import { defineBlock, type Room } from "./definition.js"
import { laidOut } from "./laid-out.js"

const rules = blockRules({ most: 7, nameShare: 46, trackShare: 20, wordsShare: 18 })
const none = { t: 0, r: 0, b: 0, l: 0 } as const
const noFigure = "No data yet"

const shareOf = ({ value, target }: Goal) => (value === null ? 0 : Math.min(1, Math.max(0, value / target)))

function targetWords({ value, target, period }: Goal, printed: string): string {
  if (value !== null && value > target) return `${printed} target exceeded`
  return period === "" ? `${printed} target` : `${printed} target ${period}`
}

function cell(
  name: string,
  col: number,
  align: "center-left" | "center-right",
  children: readonly Child[],
): LayoutFrame {
  return {
    type: "frame",
    name,
    props: {
      cell: { row: 0, col },
      sizing: { w: "fill", h: "fill" },
      layout: { mode: "column", gap: "{space.050}", padding: none, align },
    },
    children,
  }
}

function headerOf(title: string, subtitle: string, kit: Kit): readonly Child[] {
  if (title === "" && subtitle === "") return []
  return [
    {
      type: "frame",
      name: "Header",
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "column", gap: 0, padding: { ...none, b: "{space.100}" }, align: "top-left" },
      },
      children: [
        ...(title === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        ...(subtitle === "" ? [] : [kit.part("caption", { name: "Subtitle", text: subtitle })]),
      ],
    },
  ]
}

function fitProgressBars(tree: TreeNode, theme: Theme, variables: Variables, room: Room) {
  const h = Number(variables["layout.region.body.h"])
  const drawn = laidOut(tree, theme, h, room)
  if (drawn !== undefined && drawn.box.h > h)
    throw new BlockPropertyError(
      "goals",
      `progress-bars: the goals need ${String(Math.ceil(drawn.box.h))} px and a slide's body holds ${String(Math.floor(h))} px. Show the goals that carry the message here, or move them all to a table with a status column.`,
    )
}

export const progressBars = defineBlock({
  name: "progress-bars",
  need: "prove",
  purpose: "Show how far along several goals are.",
  guidance:
    'Give every goal a target on the same kind of measure and the period it is due in, such as "by 2030". Leave value null while there is no figure yet. Set focus to the goal the title is about.',
  layout: "plot",
  minimum: blockRules({ w: 928 }),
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
      throw new BlockPropertyError(
        "goals",
        `progress-bars: show at most ${String(rules.most)} goals at once. Group them under named headings on a slide each, or move them to a table with a status column.`,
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
    const rowOf = (each: Goal, at: number): LayoutFrame => {
      const key = keys[at]!
      const faded = dim(each.goal)
      return {
        type: "frame",
        name: `Goal: ${key}`,
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "grid",
            columns: [{ fr: rules.nameShare }, { fr: rules.trackShare }, { fr: rules.wordsShare }],
            rows: ["hug"],
            gap: "{space.350}",
            padding: none,
          },
        },
        children: [
          cell("Name", 0, "center-right", [
            kit.part("label", {
              name: `Name: ${key}`,
              text: each.goal,
              align: "right",
              emphasis: faded ? "muted" : "default",
            }),
          ]),
          cell("Track", 1, "center-left", [
            kit.part("progress-bar", {
              name: `Bar: ${key}`,
              share: shareOf(each),
              emphasis: faded ? "muted" : "emphasised",
              size: "small",
            }),
          ]),
          cell("Words", 2, "center-left", [
            kit.part("value-label", {
              name: `Value: ${key}`,
              text: each.value === null ? noFigure : shown(each.value, digits, suffix),
              emphasis: faded || each.value === null ? "muted" : "emphasised",
              side: "none",
            }),
            kit.part("threshold-label", {
              name: `Target: ${key}`,
              text: targetWords(each, shown(each.target, digits, suffix)),
              side: "none",
            }),
          ]),
        ],
      }
    }
    return {
      type: "frame",
      name: "Progress bars",
      props: {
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
        layout: { mode: "column", gap: "{space.200}", padding: none, align: "top-left" },
      },
      children: [...headerOf(title, subtitle, kit), ...given.map(rowOf)],
    }
  },
  fit: fitProgressBars,
})
