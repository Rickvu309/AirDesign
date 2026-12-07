import { BlockPropertyError, filled, keysOf, text, counts, type Property } from "../block-props.js"
import { drawBlock, type Child, type LayoutProps } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { type CardRow, cardColumns } from "./card-columns.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 3, most: 5, needs: 3, whole: 100, slack: 1 })
const quoted = (said: string) => JSON.stringify(said)

export type Segment = {
  readonly name: string
  readonly who: string
  readonly customers: number
  readonly value: number
  readonly needs: readonly string[]
}

const fields: ReadonlySet<string> = new Set(["name", "who", "customers", "value", "needs"])
const words = text("")
const isPercent = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= rules.whole
const isSegment = (each: unknown): each is Segment => {
  if (typeof each !== "object" || each === null || Array.isArray(each)) return false
  const { name, who, customers, value, needs } = each as Record<string, unknown>
  return (
    Object.keys(each).every((key) => fields.has(key)) &&
    words.accepts(name) &&
    words.accepts(who) &&
    isPercent(customers) &&
    isPercent(value) &&
    Array.isArray(needs) &&
    needs.every((need) => words.accepts(need))
  )
}

function segmentList(fallback: readonly Segment[]): Property<readonly Segment[]> {
  return {
    type: `a list of ${String(rules.fewest)} to ${String(rules.most)} segments, each { name, who, customers, value, needs }: name and who in text, customers and value the segment's percent of all customers and of all value (0 to 100), needs a list of 1 to ${String(rules.needs)} short lines`,
    default: fallback,
    accepts: (value): value is readonly Segment[] => Array.isArray(value) && value.every(isSegment),
  }
}

const column = (name: string, place: LayoutProps, outline: "accent1" | "text2", weight: `{${string}}`) =>
  drawBlock({
    type: "frame",
    name,
    props: {
      fills: [{ kind: "solid", color: { var: "background" } }],
      strokes: [{ kind: "solid", color: { var: outline } }],
      stroke: { weight, align: "inside", dash: "solid" },
      ...place,
    },
    children: [],
  })

const percent = (n: number) => `${String(Math.round(n * 10) / 10)}%`

function shareRow(
  kit: Kit,
  row: string,
  key: string,
  words: string,
  share: number,
  emphasis: "muted" | "emphasised",
): Child[] {
  return [
    kit.part("label", { name: `${row} share: ${key}`, text: words, size: "caption", weight: "bold", fit: "hug" }),
    kit.part("progress-bar", { name: `${row} bar: ${key}`, share: share / rules.whole, emphasis, size: "small" }),
  ]
}

export const segmentProfiles = defineBlock({
  name: "segment-profiles",
  need: "compare",
  purpose: "Size each customer segment and say what it needs and what it is worth.",
  guidance:
    'Three to five segments of one customer base, each with its name, who is in it, its percent of all customers and of all value, and one to three needs, one short line each. Measure value in one unit for every segment, such as revenue or profit, and name it in worth. Set focus to the segment the title calls out, or "" for none. One fictional user goes to persona, features ticked across products to the feature matrix, research findings to themes.',
  layout: "grid",
  minimum: { w: "{sizing.segmentProfiles.minimum.w}" },
  props: {
    worth: filled("revenue", "what value is measured in, as in 41% of revenue"),
    segments: segmentList([
      {
        name: "Micro",
        who: "1 to 9 staff",
        customers: 58,
        value: 14,
        needs: ["Set-up in under an hour", "A price under $10 a month"],
      },
      {
        name: "Small",
        who: "10 to 49 staff",
        customers: 27,
        value: 23,
        needs: ["Tax filing done for them", "Phone help at month end"],
      },
      {
        name: "Mid-market",
        who: "50 to 499 staff",
        customers: 12,
        value: 41,
        needs: ["Payroll across several states", "Links to their HR system", "A named account manager"],
      },
      {
        name: "Enterprise",
        who: "500 staff or more",
        customers: 3,
        value: 22,
        needs: ["Custom approval steps", "Audit trail and single sign-on"],
      },
    ]),
    focus: text("Mid-market", 'the segment the title calls out, or "" for none'),
  },
  variants: [],
  build: ({ worth, segments, focus }, kit) => {
    if (segments.length < rules.fewest || segments.length > rules.most)
      throw new BlockPropertyError(
        "segments",
        `segment-profiles: give ${String(rules.fewest)} to ${String(rules.most)} segments. Merge the smallest into Other, or use persona for one typical user.`,
      )
    const unnamed = segments.find(({ name }) => name.trim() === "")
    if (unnamed !== undefined) throw new BlockPropertyError("segments", "segment-profiles: name every segment.")
    const needless = segments.find(({ needs }) => needs.filter((need) => need.trim() !== "").length === 0)
    if (needless !== undefined)
      throw new BlockPropertyError(
        "segments",
        `segment-profiles: ${quoted(needless.name)} lists no need. Give one to ${String(rules.needs)} short lines on what it needs.`,
      )
    const crowded = segments.find(({ needs }) => needs.length > rules.needs)
    if (crowded !== undefined)
      throw new BlockPropertyError(
        "segments",
        `segment-profiles: ${quoted(crowded.name)} lists ${String(crowded.needs.length)} needs. Keep its top ${String(rules.needs)}.`,
      )
    for (const field of ["customers", "value"] as const) {
      const total = segments.reduce((sum, each) => sum + each[field], 0)
      if (total > rules.whole + rules.slack)
        throw new BlockPropertyError(
          "segments",
          `segment-profiles: the ${field} shares add to ${percent(total)}. Give each segment's percent of the whole, so they add to 100% or less.`,
        )
    }
    const wanted = focus.trim()
    if (wanted !== "" && !segments.some(({ name }) => name.trim() === wanted))
      throw new BlockPropertyError(
        "focus",
        `segment-profiles: focus names no segment. Give one of ${segments.map(({ name }) => quoted(name)).join(", ")}, or "" for none.`,
      )
    const keys = keysOf(
      segments.map(({ name }) => name),
      (at) => `Segment ${String(at + 1)}`,
    )
    const picked = segments.findIndex(({ name }) => wanted !== "" && name.trim() === wanted)
    const rows: readonly CardRow[] = [
      ...(picked < 0
        ? []
        : [
            {
              name: "Focus",
              cells: segments.map((_, at) =>
                at === picked ? [kit.part("tag", { name: "Focus", text: "Focus", emphasis: "emphasised" })] : [],
              ),
            },
          ]),
      {
        name: "Head",
        cells: segments.map(({ name, who }) => [
          kit.part("header", { name: "Name", text: name, size: "small" }),
          ...(who.trim() === ""
            ? []
            : [kit.part("note", { name: "Who", text: who, size: "small", emphasis: "muted" })]),
        ]),
      },
      {
        name: "Customers",
        cells: segments.map(({ customers }, at) =>
          shareRow(kit, "Customers", keys[at]!, `${percent(customers)} of customers`, customers, "muted"),
        ),
      },
      {
        name: "Value",
        close: true,
        cells: segments.map(({ value }, at) =>
          shareRow(kit, "Value", keys[at]!, `${percent(value)} of ${worth}`, value, "emphasised"),
        ),
      },
      {
        name: "Needs",
        cells: segments.map(({ needs }) => {
          const lines = needs.map((need) => need.trim()).filter((need) => need !== "")
          const needKeys = keysOf(lines)
          return [
            kit.part("label", { name: "Needs", text: "Needs", size: "small", emphasis: "muted" }),
            ...lines.map((line, at) =>
              kit.part("list-item", { name: `Need: ${needKeys[at]!}`, text: line, size: "caption", marker: "bullet" }),
            ),
          ]
        }),
      },
    ]
    return cardColumns(kit, {
      name: "Segment profiles",
      keys,
      rows,
      gutter: kit.number("{layout.region.segmentProfiles.gutterShare}"),
      joined: false,
      picked: {
        index: picked,
        draw: (name, place) => column(name, place, "accent1", "{part.segmentProfiles.focus.weight}"),
      },
      plain: (name, place) => column(name, place, "text2", "{part.segmentProfiles.column.weight}"),
    })
  },
  advice: "Merge small segments into Other, or move the full needs list to a table.",
})
