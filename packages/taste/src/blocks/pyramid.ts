import { BlockPropertyError, type Item, items, keysOf, text, counts } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 3, most: 7 })

type Tier = Item<"name" | "caption">

const none = { t: 0, r: 0, b: 0, l: 0 } as const

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `pyramid: ${note}`)
}

function checked(tiers: readonly Tier[], order: string): readonly Tier[] {
  if (tiers.length < rules.fewest)
    refuse(
      "tiers",
      `give at least ${String(rules.fewest)} tiers; two levels are a pair, so use comparison, or a statement that names the top level`,
    )
  if (tiers.length > rules.most)
    refuse(
      "tiers",
      `seven tiers is the cap; group neighbouring levels under one name, or use a ranked list when every level needs its own row`,
    )
  const named = tiers.map(({ name }) => name.trim())
  named.forEach((name, at) => {
    if (name === "") refuse("tiers", `name tier ${String(at + 1)}`)
    if (named.indexOf(name) !== at) refuse("tiers", `two tiers are named "${name}"; give each level its own name`)
  })
  if (order.trim() === "")
    refuse(
      "order",
      'say what moving up the pyramid means, such as "Assets per client rise to the top", so the reader knows what the order ranks',
    )
  return tiers
}

function lane(kit: Kit, name: string, key: string, at: number, count: number): LayoutFrame {
  const apex = kit.number("{layout.region.pyramid.apexShare}")
  const step = (1 - apex) / count
  const top = apex + at * step
  const slant = step / 2
  const outside = ((count - 1 - at) * step) / 2
  const tracks = [
    { share: outside, role: "outside" },
    { share: slant, role: "slant" },
    { share: top, role: "top" },
    { share: slant, role: "slant" },
    { share: outside, role: "outside" },
  ] as const
  const kept = tracks.filter(({ share }) => share > 0)
  const first = kept.findIndex(({ role }) => role === "slant")
  const last = kept.findLastIndex(({ role }) => role === "slant")
  const inside = kept.findIndex(({ role }) => role === "top")
  return {
    type: "frame",
    name: `Lane: ${key}`,
    props: {
      sizing: { w: "fill", h: "fill" },
      cell: { row: at + 1, col: 1 },
      layout: {
        mode: "grid",
        columns: kept.map(({ share }) => ({ fr: share })),
        rows: [{ fr: 1 }],
        gap: 0,
        padding: none,
      },
    },
    children: [
      kit.part(
        "tier",
        { name: `Tier: ${key}`, taper: slant / (top + step), narrows: "up" },
        { cell: { row: 0, col: first, colSpan: last - first + 1 } },
      ),
      {
        type: "frame",
        name: `Inside: ${key}`,
        props: {
          sizing: { w: "fill", h: "fill" },
          cell: { row: 0, col: inside },
          layout: {
            mode: "column",
            gap: 0,
            padding: { ...none, r: "{space.100}", l: "{space.100}" },
            align: "center-center",
          },
        },
        children: [
          kit.part("label", { name: `Name: ${key}`, text: name, size: "minor", align: "center", on: "accent" }),
        ],
      },
    ],
  }
}

function note(kit: Kit, caption: string, key: string, at: number): readonly Child[] {
  if (caption.trim() === "") return []
  return [
    {
      type: "frame",
      name: `Note: ${key}`,
      props: {
        sizing: { w: "fill", h: "fill" },
        cell: { row: at + 1, col: 2 },
        layout: { mode: "column", gap: 0, padding: { ...none, l: "{gap.group}" }, align: "center-left" },
      },
      children: [kit.part("caption", { name: `Caption: ${key}`, text: caption })],
    },
    kit.part("leader-line", {
      name: `Tier guide: ${key}`,
      from: `Tier: ${key}`,
      fromSite: "r",
      to: `Note: ${key}`,
      toSite: "l",
    }),
  ]
}

export const pyramid = defineBlock({
  name: "pyramid",
  need: "explain",
  purpose: "Rank levels of one ordered scale, narrowest at the top.",
  guidance:
    "List three to seven tiers from the top down, each a level of one scale, such as priority, rank or reach, named in the same form. Say in order what moving up means; it is drawn as an arrow beside the tiers. The tiers narrow at a steady rate and every tier gets the same depth, so a quantity a tier stands for goes in its caption, not its width. Use a funnel when each stage holds what survived the one before, layers for a technical stack, and a bar chart when the sizes are values to compare.",
  layout: "sequence",
  minimum: { w: "{sizing.pyramid.minimum.w}", h: "{sizing.pyramid.minimum.h}" },
  props: {
    tiers: items(
      ["name", "caption"],
      [
        { name: "Private clients", caption: "$1M or more invested · 2,100 clients" },
        { name: "Premier clients", caption: "$100k to $1M invested · 38,000 clients" },
        { name: "Affluent clients", caption: "$25k to $100k invested · 210,000 clients" },
        { name: "Everyday clients", caption: "Under $25k invested · 1.4M clients" },
      ],
      { min: 2, max: 8 },
    ),
    order: text("Assets per client rise to the top"),
  },
  variants: [],
  advice:
    "A tier name or caption may wrap to two lines: give the block more height so every tier deepens by the same amount, or shorten the longest words. Never shrink one name to fit the top.",
  build: ({ tiers: raw, order }, kit) => {
    const tiers = checked(raw, order)
    const keys = keysOf(tiers.map(({ name }) => name))
    return {
      type: "frame",
      name: "Pyramid",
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
          columns: ["hug", { fr: "{layout.region.pyramid.pyramidShare}" }, { fr: "{layout.region.pyramid.noteShare}" }],
          rows: ["hug", ...tiers.map(() => ({ fr: 1 }))],
          gap: "{space.100}",
          padding: none,
        },
      },
      children: [
        {
          type: "frame",
          name: "Order",
          props: {
            sizing: { w: "hug", h: "fill" },
            cell: { row: 0, col: 0, rowSpan: tiers.length + 1 },
            layout: { mode: "column", gap: 0, padding: { ...none, r: "{gap.related}" }, align: "top-left" },
          },
          children: [kit.part("axis", { name: "Order axis", direction: "up" })],
        },
        kit.part(
          "label",
          { name: "Order name", text: order, size: "small", emphasis: "muted" },
          { cell: { row: 0, col: 1, colSpan: 2 } },
        ),
        ...tiers.flatMap(({ name, caption }, at) => [
          lane(kit, name, keys[at]!, at, tiers.length),
          ...note(kit, caption, keys[at]!, at),
        ]),
      ],
    }
  },
})
