import { BlockPropertyError, type Stage, stages, keysOf, counts } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 3, most: 6 })

const forms = ["beside", "compact"] as const
type Form = (typeof forms)[number]
const columns = { beside: { names: 0, lanes: 1, drops: 2 }, compact: { names: 1, lanes: 0 } } as const

const none = { t: 0, r: 0, b: 0, l: 0 } as const
const grouped = new Intl.NumberFormat("en-US")
const notMeasured = "n/a"

const refuse = (note: string): never => {
  throw new BlockPropertyError("stages", `funnel: ${note}`)
}

function checked(given: readonly Stage[]): readonly Stage[] {
  if (given.length < rules.fewest)
    refuse(
      `give at least ${String(rules.fewest)} stages; ${String(given.length)} is one comparison, so show the two values side by side or use a waterfall`,
    )
  if (given.length > rules.most)
    refuse(
      `keep ${String(rules.fewest)} to ${String(rules.most)} stages; group neighbouring stages under one name or move the rest to a table beside the funnel`,
    )
  const named = given.map(({ name }) => name)
  const twice = named.find((name, at) => named.indexOf(name) !== at)
  if (twice !== undefined) refuse(`two stages are named "${twice}"; give each stage its own name`)
  const [first] = given
  if (first?.reason?.trim())
    refuse(
      `"${first.name}" is the first stage and loses nothing, so it takes no reason; add the stage it narrows from, or leave its reason empty`,
    )
  given.reduce<number | undefined>((before, { name, count }) => {
    if (typeof count !== "number") return before
    if (before !== undefined && count > before)
      refuse(
        `"${name}" holds more than a stage before it; a funnel only narrows, so show a rise with a column chart or a waterfall`,
      )
    return count
  }, undefined)
  return given
}

function lane(kit: Kit, key: string, at: number, count: number, words: string, form: Form): LayoutFrame {
  const step = (1 - kit.number("{layout.region.funnel.neckShare}")) / (count - 1)
  const top = 1 - at * step
  const neckTaper = form === "beside" ? top * step : 0
  const bottom = top - (at === count - 1 ? neckTaper : step)
  const outside = (1 - top) / 2
  const slant = (top - bottom) / 2
  const tracks = [outside, slant, bottom, slant, outside]
  const kept = tracks.flatMap((share, track) => (share > 0 ? [{ share, track }] : []))
  const column = (track: number) => kept.findIndex((each) => each.track === track)
  const first = kept.find(({ track }) => track > 0 && track < tracks.length - 1)!.track
  const last = kept.findLast(({ track }) => track > 0 && track < tracks.length - 1)!.track
  return {
    type: "frame",
    name: `Lane: ${key}`,
    props: {
      sizing: { w: "fill", h: "fill" },
      cell: { row: at * 2, col: columns[form].lanes, rowSpan: 2 },
      layout: {
        mode: "grid",
        columns: kept.map(({ share }) => ({ fr: share })),
        rows: [{ fr: 1 }],
        gap: 0,
        padding: { t: 0, r: "{gap.group}", b: 0, l: "{gap.group}" },
      },
    },
    children: [
      kit.part(
        "tier",
        { name: `Tier: ${key}`, taper: slant / top },
        { cell: { row: 0, col: column(first), colSpan: column(last) - column(first) + 1 } },
      ),
      ...(words === ""
        ? []
        : [
            {
              type: "frame",
              name: `Count: ${key}`,
              props: {
                sizing: { w: "fill", h: "fill" },
                cell: { row: 0, col: column(2) },
                layout: { mode: "column", gap: 0, padding: none, align: "center-center" },
              },
              children: [
                kit.part("value-label", {
                  name: `Value: ${key}`,
                  text: words,
                  on: "accent",
                  size: "large",
                  emphasis: "emphasised",
                  side: "inside",
                }),
              ],
            } satisfies LayoutFrame,
          ]),
    ],
  }
}

function drop(kit: Kit, given: readonly Stage[], key: string, at: number, form: Form): readonly Child[] {
  const { count, reason = "" } = given[at]!
  const before = given[at - 1]?.count
  const lost = typeof count === "number" && typeof before === "number" ? before - count : 0
  const said = [
    ...(lost > 0
      ? [
          kit.part("delta", {
            name: `Lost: ${key}`,
            value: grouped.format(lost),
            direction: "down",
            better: "up",
            mark: "sign",
            emphasis: "muted",
          }),
        ]
      : []),
    ...(reason.trim() === "" ? [] : [kit.part("caption", { name: `Reason: ${key}`, text: reason })]),
  ]
  if (said.length === 0) return []
  return [
    {
      type: "frame",
      name: `Drop: ${key}`,
      props: {
        sizing: { w: "fill", h: "fill" },
        cell: { row: at * 2 - 1, col: form === "beside" ? columns.beside.drops : columns.compact.names, rowSpan: 2 },
        layout:
          form === "beside"
            ? { mode: "column", gap: "{space.050}", padding: none, align: "center-left" }
            : { mode: "row", gap: "{space.150}", padding: none, align: "center-left" },
      },
      children: said,
    },
  ]
}

export const funnel = defineBlock({
  name: "funnel",
  need: "explain",
  purpose: "Show drop-off through stages.",
  guidance:
    "Each stage holds what is left after the stage before it, widest first. Give every stage its count, or none of them for a screen by criteria, and say at each stage why it lost what it lost. The tiers narrow at a steady rate; the counts, not the widths, carry the size.",
  layout: "sequence",
  minimum: { beside: { w: "{sizing.funnel.minimum.beside.w}" }, compact: { w: "{sizing.funnel.minimum.compact.w}" } },
  props: {
    stages: stages(
      [
        { name: "Leads", count: 12400, reason: "" },
        { name: "Qualified leads", count: 3720, reason: "No fit with the target segment" },
        { name: "Proposals sent", count: 890, reason: "No budget this year" },
        { name: "Deals won", count: 214, reason: "No agreement on price or timing" },
      ],
      { min: rules.fewest, max: rules.most },
    ),
  },
  variants: [],
  forms,
  build: ({ stages: raw }, kit, form) => {
    const given = checked(raw)
    const counted = given.some(({ count }) => typeof count === "number")
    const keys = keysOf(given.map(({ name }) => name))
    return {
      type: "frame",
      name: "Funnel",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.body.w}",
          h: "{layout.region.body.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: {
          mode: "grid",
          columns:
            form === "beside"
              ? [
                  { fr: "{layout.region.funnel.besideNameShare}" },
                  { fr: "{layout.region.funnel.besideFunnelShare}" },
                  { fr: "{layout.region.funnel.besideNoteShare}" },
                ]
              : [
                  { fr: "{layout.region.funnel.compactFunnelShare}" },
                  { fr: "{layout.region.funnel.compactNameShare}" },
                ],
          rows: given.flatMap(() => [{ fr: 1 }, { fr: 1 }]),
          gap: "{space.100}",
          padding: none,
        },
      },
      children: given.flatMap(({ name, count }, at) => {
        const key = keys[at]!
        const dropped = drop(kit, given, key, at, form)
        const stage: LayoutFrame = {
          type: "frame",
          name: `Stage: ${key}`,
          props: {
            sizing: { w: "fill", h: "fill" },
            cell: { row: at * 2, col: columns[form].names, rowSpan: 2 },
            layout: {
              mode: "column",
              gap: 0,
              padding: form === "beside" ? { ...none, r: "{space.100}" } : none,
              align: form === "beside" ? "center-right" : "center-left",
            },
          },
          children: [
            kit.part("label", {
              name: `Name: ${key}`,
              text: name,
              align: form === "beside" ? "right" : "left",
            }),
          ],
        }
        const words = !counted ? "" : typeof count === "number" ? grouped.format(count) : notMeasured
        return [
          stage,
          lane(kit, key, at, given.length, words, form),
          ...dropped,
          ...(form === "beside"
            ? [
                kit.part("leader-line", {
                  name: `Stage guide: ${key}`,
                  from: `Stage: ${key}`,
                  fromSite: "r",
                  to: `Tier: ${key}`,
                  toSite: "l",
                }),
              ]
            : []),
        ]
      }),
    }
  },
})
