import {
  BlockPropertyError,
  type Emphasis,
  names,
  series,
  type Series,
  text,
  keysOf,
  counts,
} from "../../../block-props.js"
import { type Child, plotFrame } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import {
  chartFrame,
  digitsOf,
  shown,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
} from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { sourceProperty } from "../../../families/charts/source-line.js"

const rules = counts({ most: 15, lit: 4 })
const rooms = {
  regular: "{layout.region.slope.regular.labelRoomShare}",
  spread: "{layout.region.slope.spread.labelRoomShare}",
} as const
type Form = keyof typeof rooms
const missing = "n/a"

type End = { readonly key: string; readonly value: number; readonly at: number }

export function spread(ends: readonly End[], room: number, low: number, high: number): ReadonlyMap<string, number> {
  const down = ends.toSorted((a, b) => b.value - a.value)
  const at = down.map(({ value }) => value)
  for (let i = 1; i < at.length; i += 1) at[i] = Math.min(at[i]!, at[i - 1]! - room)
  const floor = Math.min(low, high - room * (at.length - 1))
  if (at.length > 0) at[at.length - 1] = Math.max(at.at(-1)!, floor)
  for (let i = at.length - 2; i >= 0; i -= 1) at[i] = Math.max(at[i]!, at[i + 1]! + room)
  return new Map(down.map(({ key }, i) => [key, at[i]!]))
}

function endLabels(
  side: "start" | "end",
  ends: readonly End[],
  placed: ReadonlyMap<string, number>,
  words: (end: End) => string,
  light: (end: End) => Emphasis,
  pointed: ReadonlySet<string>,
  room: number,
  kit: Kit,
): { readonly labels: readonly Child[]; readonly leaders: readonly Child[] } {
  const role = side === "start" ? "Start" : "End"
  const leaderThreshold = kit.number("{layout.region.slope.leaderThresholdShare}")
  const drawn = ends.map((end) => {
    const y = placed.get(end.key)!
    const label = `${role} label: ${end.key}`
    const marked = light(end)
    const led = pointed.has(end.key) && Math.abs(y - end.value) > leaderThreshold * room
    return {
      label: kit.part(
        "value-label",
        {
          name: label,
          text: words(end),
          emphasis: marked === "emphasised" ? "default" : marked,
          side: side === "start" ? "left" : "right",
          from: "centre",
        },
        {
          plot: { x: side === "start" ? 0 : 1, y },
          sizing: { w: "hug", h: "hug", maxW: "{layout.region.barNames.w}" },
        },
      ),
      leaders: led
        ? [
            kit.part("leader-line", {
              name: `${role} leader: ${end.key}`,
              from: `${role}: ${end.key}`,
              to: label,
              fromSite: side === "start" ? "l" : "r",
              toSite: side === "start" ? "r" : "l",
            }),
          ]
        : [],
    }
  })
  return { labels: drawn.map(({ label }) => label), leaders: drawn.flatMap(({ leaders }) => leaders) }
}

export const slope = defineBlock({
  name: "slope",
  evidence: ["Two readings for each group", "Two checkpoints or ranks over time"],
  purpose: "Show who rose and who fell between two points in time.",
  guidance:
    "Give each line exactly two values, one per end, in the same unit. Name in focus the lines the title is about; with more than four lines the rest are grey. Three or more points in time go to the line block.",
  layout: "plot",
  minimum: {
    regular: { w: "{sizing.slope.minimum.regular.w}", h: "{sizing.slope.minimum.regular.h}" },
    spread: { w: "{sizing.slope.minimum.spread.w}", h: "{sizing.slope.minimum.spread.h}" },
  },
  props: {
    title: text("Customers now rate the app above branches", titleMeaning),
    subtitle: text("Share of customers satisfied by channel, 2023 and 2025, %", subtitleMeaning),
    ends: names(["2023", "2025"], { min: 2, max: 2 }, "names for the two ends, the earlier first"),
    rows: series(
      [
        ["App", [62, 81]],
        ["Branch", [78, 74]],
        ["Website", [65, 72]],
        ["Chat", [48, 69]],
        ["Phone", [70, 66]],
      ],
      { min: 2, max: rules.most },
      `a list of 2 to ${String(rules.most)} [name, [start, end]] lines with different names, null for a missing value`,
    ),
    focus: names(
      ["App", "Branch"],
      { min: 0, max: rules.lit },
      "names of the lines the title is about, drawn in colour; with more than four lines the others are grey",
    ),
    suffix: text("%", suffixMeaning),
    note: text(
      "",
      'text under the chart saying why a value is missing, such as "Chat: launched 2024"; needed when a value is null',
    ),
    source: sourceProperty,
  },
  variants: [],
  forms: ["regular", "spread"],
  build: ({ source, title, subtitle, ends, rows: given, focus, suffix, note }, kit, form: Form) => {
    if (given.some(([, values]) => values.length !== 2))
      throw new BlockPropertyError(
        "rows",
        "slope: give each line two values, a start and an end; more points go to the line block",
      )
    if (given.some(([, values]) => values.every((value) => value === null)))
      throw new BlockPropertyError("rows", "slope: give each line at least one value, or leave the line out")
    if (note === "" && given.some(([, values]) => values.includes(null)))
      throw new BlockPropertyError("note", "slope: say in note why a value is missing")
    const unknown = focus.find((name) => !given.some(([each]) => each === name))
    if (unknown !== undefined)
      throw new BlockPropertyError(
        "focus",
        `slope: focus names ${JSON.stringify(unknown)}, which is not a line; use one of ${given.map(([name]) => JSON.stringify(name)).join(", ")}`,
      )
    if (given.length > rules.lit && focus.length === 0)
      throw new BlockPropertyError(
        "focus",
        `slope: with more than ${String(rules.lit)} lines, name in focus the lines the title is about so the rest can be grey`,
      )
    const keys = keysOf(given.map(([name]) => name))
    const values = given.flatMap(([, each]) => each.flatMap((value) => (value === null ? [] : [value])))
    const digits = digitsOf(values)
    const low = Math.min(...values)
    const high = Math.max(...values)
    const span = high > low ? high - low : 1
    const lightOf = (name: string): Emphasis =>
      focus.length === 0 ? "default" : focus.includes(name) ? "emphasised" : "muted"
    const endsAt = (side: 0 | 1): readonly End[] =>
      given.flatMap(([, row], at) => (row[side] === null ? [] : [{ key: keys[at]!, value: row[side]!, at }]))
    const starts = endsAt(0)
    const finishes = endsAt(1)
    const lonely = (side: 0 | 1): readonly End[] =>
      given.flatMap(([, row], at) => (row[side] === null ? [{ key: keys[at]!, value: row[1 - side]!, at }] : []))
    const room = kit.number(rooms[form]) * span
    const left = spread([...starts, ...lonely(0)], room, low, high)
    const right = spread([...finishes, ...lonely(1)], room, low, high)
    const placed = [...left.values(), ...right.values()]
    const bottom = Math.min(low, ...placed)
    const top = Math.max(high, ...placed)
    const down = (value: number) => (top - value) / (top - bottom)
    const light = ({ at }: End) => lightOf(given[at]![0])
    const printed = (value: number) => shown(value, digits, suffix)
    const drawnFirst = (a: Series, b: Series) => Number(lightOf(a[0]) !== "muted") - Number(lightOf(b[0]) !== "muted")
    const lines = given.toSorted(drawnFirst).flatMap((row): readonly Child[] => {
      const [name, [start, end]] = row
      const key = keys[given.indexOf(row)]!
      return start === null || end === null
        ? []
        : [
            kit.part("line", {
              name: `Line: ${key}`,
              emphasis: lightOf(name),
              points: [
                [0, down(start!)],
                [1, down(end!)],
              ],
            }),
          ]
    })
    const points = given.flatMap(([name, [start, end]], at): readonly Child[] => [
      ...(start === null
        ? []
        : [kit.part("point", { name: `Start: ${keys[at]!}`, emphasis: lightOf(name) }, { plot: { x: 0, y: start! } })]),
      ...(end === null
        ? []
        : [kit.part("point", { name: `End: ${keys[at]!}`, emphasis: lightOf(name) }, { plot: { x: 1, y: end! } })]),
    ])
    const missingAt = (side: 0 | 1) => new Set(lonely(side).map(({ key }) => key))
    const noStart = missingAt(0)
    const noEnd = missingAt(1)
    const startLabels = endLabels(
      "start",
      [...starts, ...lonely(0)],
      left,
      ({ key, value }) => (noStart.has(key) ? missing : printed(value)),
      light,
      new Set(starts.map(({ key }) => key)),
      room,
      kit,
    )
    const finishLabels = endLabels(
      "end",
      [...finishes, ...lonely(1)],
      right,
      ({ key, value, at }) => `${noEnd.has(key) ? missing : `**${printed(value)}**`} ${given[at]![0]}`,
      light,
      new Set(finishes.map(({ key }) => key)),
      room,
      kit,
    )
    return chartFrame(
      "Slope chart",
      "{layout.region.slope.w}",
      { title, subtitle, source },
      plotFrame(
        "Plot",
        {
          sizing: { w: "fill", h: "fill" },
          x: { kind: "linear", min: 0, max: 1 },
          y: { kind: "linear", min: bottom, max: top > bottom ? top : bottom + 1 },
        },
        [
          ...keysOf(ends).map((key, at) =>
            kit.part(
              "label",
              {
                name: `Period: ${key}`,
                text: ends[at]!,
                emphasis: "muted",
                size: "caption",
                side: "above",
                fit: "hug",
              },
              { plot: { x: at, y: "start" } },
            ),
          ),
          ...lines,
          ...startLabels.labels,
          ...finishLabels.labels,
          ...points,
          ...startLabels.leaders,
          ...finishLabels.leaders,
        ],
      ),
      kit,
      note,
    )
  },
  advice: "Keep the lines the title is about, or show the change as a dot plot.",
})
