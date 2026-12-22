import {
  pastMost,
  advise,
  BlockPropertyError,
  type Item,
  items,
  keysOf,
  text,
  counts,
  quote,
} from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, gridFrame, noPadding, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 3, most: 7 })

type Tier = Item<"name" | "caption">
const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `pyramid: ${note}`)
}

function checked(tiers: readonly Tier[], order: string): readonly Tier[] {
  if (tiers.length < rules.fewest)
    advise(
      "tiers",
      "block-count",
      `two levels are a pair; a pyramid reads best with ${String(rules.fewest)} to ${String(rules.most)}. Add the levels between, or use a comparison or a statement that names the top level.`,
    )
  pastMost("tiers", tiers.length, rules.most, {
    things: "tiers",
    reads: "a pyramid",
    fix: "Group neighbouring levels under one name, or use a ranked list when every level needs its own row.",
  })
  const named = tiers.map(({ name }) => name.trim())
  named.forEach((name, at) => {
    if (name === "") refuse("tiers", `name tier ${String(at + 1)}`)
    if (named.indexOf(name) !== at) refuse("tiers", `two tiers are named ${quote(name)}; give each level its own name`)
  })
  if (order.trim() === "")
    refuse(
      "order",
      'say what moving up the pyramid means, such as "Assets per client rise to the top", so the reader knows what the order ranks',
    )
  return tiers
}

function lane(kit: Kit, name: string, key: string, at: number, count: number, hasNote: boolean): LayoutFrame {
  const apex = kit.number("{layout.region.pyramid.apexShare}")
  const step = (1 - apex) / count
  const top = apex + at * step
  const slant = step / 2
  const outside = ((count - 1 - at) * step) / 2
  const tracks = [
    { share: outside, role: "outside" },
    { share: slant, role: "left" },
    { share: top, role: "top" },
    { share: slant / 2, role: "inner" },
    { share: slant / 2, role: "right" },
    { share: outside, role: "outside" },
  ] as const
  const kept = tracks.filter(({ share }) => share > 0)
  const first = kept.findIndex(({ role }) => role === "left")
  const last = kept.findIndex(({ role }) => role === "right")
  const inside = kept.findIndex(({ role }) => role === "top")
  return gridFrame(
    `Lane: ${key}`,
    {
      sizing: { w: "fill", h: "fill" },
      cell: { row: at + 1, col: 1 },
      columns: kept.map(({ share }) => ({ fr: share })),
      rows: [{ fr: 1 }],
    },
    [
      kit.part(
        "tier",
        { name: `Tier: ${key}`, taper: slant / (top + step), narrows: "up" },
        { cell: { row: 0, col: first, colSpan: last - first + 1 } },
      ),
      columnFrame(
        `Inside: ${key}`,
        {
          sizing: { w: "fill", h: "fill" },
          cell: { row: 0, col: inside },
          padding: { ...noPadding, r: "{space.100}", l: "{space.100}" },
          align: "center-center",
        },
        [kit.part("label", { name: `Name: ${key}`, text: name, size: "minor", align: "center", on: "accent" })],
      ),
      ...(hasNote
        ? [columnFrame(`Guide origin: ${key}`, { sizing: { w: "fill", h: "fill" }, cell: { row: 0, col: last } }, [])]
        : []),
    ],
  )
}

function note(kit: Kit, caption: string, key: string, at: number, column: number): readonly Child[] {
  return [
    columnFrame(
      `Note: ${key}`,
      {
        sizing: { w: "fill", h: "fill" },
        cell: { row: at + 1, col: column },
        padding: { ...noPadding, l: "{gap.group}" },
        align: "center-left",
      },
      [kit.part("caption", { name: `Caption: ${key}`, text: caption })],
    ),
    kit.part("leader-line", {
      name: `Tier guide: ${key}`,
      from: `Guide origin: ${key}`,
      fromSite: "l",
      to: `Note: ${key}`,
      toSite: "l",
    }),
  ]
}

export const pyramid = defineBlock({
  name: "pyramid",
  evidence: ["Nested, stacked or ranked levels"],
  purpose: "Rank levels of one ordered scale, narrowest at the top.",
  guidance:
    "List three to seven tiers from the top down, each a level of one scale, such as priority, rank or reach, named in the same form. Say in order what moving up means; it is drawn as an arrow beside the tiers. The tiers narrow at a steady rate and every tier gets the same depth, so a quantity a tier stands for goes in its caption, not its width. Use a funnel when each stage holds what survived the one before, layers for a technical stack, and a bar chart when the sizes are values to compare.",
  layout: "sequence",
  minimum: { w: "{sizing.pyramid.minimum.w}", h: "{sizing.pyramid.minimum.h}" },
  props: {
    tiers: items(
      ["name", "caption"],
      [
        { name: "Private clients", caption: "$1M or more invested, 2,100 clients" },
        { name: "Premier clients", caption: "$100k to $1M invested, 38,000 clients" },
        { name: "Affluent clients", caption: "$25k to $100k invested, 210,000 clients" },
        { name: "Everyday clients", caption: "Under $25k invested, 1.4M clients" },
      ],
      { min: rules.fewest, max: rules.most, deferMax: true, least: 2 },
    ),
    order: text("Assets per client rise to the top"),
  },
  variants: [],
  advice:
    "A tier name or caption may wrap to two lines: give the block more height so every tier deepens by the same amount, or shorten the longest words. Never shrink one name to fit the top.",
  build: ({ tiers: raw, order }, kit) => {
    const tiers = checked(raw, order)
    const keys = keysOf(tiers.map(({ name }) => name))
    const columns = [
      "hug",
      { fr: "{layout.region.pyramid.pyramidShare}" },
      { px: kit.number("{space.500}") },
      { fr: "{layout.region.pyramid.noteShare}" },
    ] as const
    const noteColumn = columns.length - 1
    return gridFrame(
      "Pyramid",
      {
        box: originBox("{layout.region.body.w}", "{layout.region.body.h}"),
        sizing: { w: "fixed", h: "fixed" },
        columns,
        rows: ["hug", ...tiers.map(() => ({ fr: 1 }))],
        gap: "{space.100}",
      },
      [
        columnFrame(
          "Order",
          {
            sizing: { w: "hug", h: "fill" },
            cell: { row: 0, col: 0, rowSpan: tiers.length + 1 },
            padding: { ...noPadding, r: "{gap.related}" },
          },
          [kit.part("axis", { name: "Order axis", direction: "up" })],
        ),
        kit.part(
          "label",
          { name: "Order name", text: order, size: "heading-compact" },
          { cell: { row: 0, col: 1, colSpan: noteColumn } },
        ),
        ...tiers.flatMap(({ name, caption }, at) => {
          const key = keys[at]!
          const hasNote = caption.trim() !== ""
          return [
            lane(kit, name, key, at, tiers.length, hasNote),
            ...(hasNote ? note(kit, caption, key, at, noteColumn) : []),
          ]
        }),
      ],
    )
  },
})
