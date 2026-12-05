import {
  itemOrder,
  type ListMarker,
  BlockPropertyError,
  focusIn,
  type Item,
  items,
  keysOf,
  text,
  counts,
} from "../block-props.js"
import { type Child, drawBlock, type LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 3, most: 10, roomyStages: 4 })
const heights = { "one line": "short", "two lines": "regular" } as const

type Stage = Item<"name" | "detail" | "value">
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const gutter = { t: 0, r: "{gap.group}", b: 0, l: 0 } as const
const inset = { t: "{inset.text}", r: "{inset.text}", b: "{inset.text}", l: "{inset.text}" } as const
const headerInset = {
  t: "{part.chevron.inset}",
  r: "{space.200}",
  b: "{part.chevron.inset}",
} as const
const notchInset = {
  short: { compact: "{space.500}", wide: "{space.700}" },
  regular: { compact: "{space.700}", wide: "{space.800}" },
} as const
const notMeasured = "Not measured"

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `value-chain: ${note}`)
}

function checked(stages: readonly Stage[]) {
  if (stages.length < rules.fewest)
    refuse("stages", "two stages are not a chain; use a comparison or a before and after")
  if (stages.length > rules.most)
    refuse(
      "stages",
      "ten stages is the cap; group neighbouring stages under one name, or split the chain into upstream and downstream slides",
    )
  const names = stages.map(({ name }) => name.trim())
  names.forEach((name, at) => {
    if (name === "") refuse("stages", `name stage ${String(at + 1)}`)
    if (names.indexOf(name) !== at) refuse("stages", `two stages are named "${name}"; give each stage its own name`)
  })
  return names
}

const rowOf = (name: string, children: readonly Child[]): LayoutFrame => ({
  type: "frame",
  name,
  props: {
    sizing: { w: "fill", h: "hug" },
    layout: { mode: "row", gap: "{gap.related}", padding: flat, align: "top-left" },
  },
  children,
})

function header(
  kit: Kit,
  name: string,
  key: string,
  at: number,
  { lit, height, wideStages }: { lit: boolean; height: (typeof heights)[keyof typeof heights]; wideStages: boolean },
): Child[] {
  const cell = { row: 0, col: at }
  const on = lit ? "accent" : "page"
  const padding = {
    ...headerInset,
    l: at === 0 ? "{space.300}" : notchInset[height][wideStages ? "wide" : "compact"],
  } as const
  const first = at === 0
  const chevron = kit.part(
    "chevron",
    {
      name: `Chevron: ${key}`,
      tail: first ? "flat" : "notched",
      tone: "light",
      height,
      emphasis: lit ? "emphasised" : "default",
    },
    { cell },
  )
  return [
    drawBlock({
      ...chevron,
      props: { ...chevron.props, geometry: { kind: "preset", name: first ? "homePlate" : "chevron" } },
    }),
    {
      type: "frame",
      name: `Stage header: ${key}`,
      props: {
        cell,
        sizing: { w: "fill", h: "fill" },
        layout: { mode: "row", gap: "{part.chevron.inset}", padding, align: "center-left" },
      },
      children: [
        kit.part("marker-number", { name: `Stage number: ${key}`, number: at + 1, treatment: "axis", on }),
        kit.part(
          "label",
          { name: `Stage: ${key}`, text: name, size: "subheading", alignV: "center", on },
          { sizing: { w: "fill", h: "fill" } },
        ),
      ],
    },
  ]
}

function detail(kit: Kit, { detail: said, value }: Stage, key: string, valued: boolean, marker: ListMarker): Child {
  return {
    type: "frame",
    name: `Detail: ${key}`,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: "{gap.related}", padding: gutter, align: "top-left" },
    },
    children: [
      ...(valued
        ? [
            kit.part("caption", {
              name: `Value: ${key}`,
              text: value.trim() === "" ? notMeasured : value,
              ink: "inherit",
              weight: "bold",
              emphasis: value.trim() === "" ? "muted" : "default",
            }),
          ]
        : []),
      ...(said.trim() === ""
        ? []
        : [kit.part("list-item", { name: `Activities: ${key}`, text: said, size: "caption", marker })]),
    ],
  }
}

export const valueChain = defineBlock({
  name: "value-chain",
  need: "explain",
  purpose: "Show the stages a product passes through, from first input to the end user.",
  guidance:
    "List three to ten stages in the order value is added, first input first, each named in the same form, with what happens there as detail, one item per line. Independent activities use bullets. Choose the number marker for steps in order. When the point is where value is added or lost, give every stage its value, cost or share; a stage left without one reads Not measured. Put anything that spans every stage, such as a support activity or a cross-cutting issue, in support: it is drawn as one band across the chain, not as a stage. Set focus to the stage the title is about. Use a process flow for one team's steps, phases for a programme in time, and a stage gate when decisions sit between the stages.",
  layout: "sequence",
  minimum: { w: "{sizing.valueChain.minimum.w}" },
  props: {
    stages: items(
      ["name", "detail", "value"],
      [
        {
          name: "Growing",
          detail: "Smallholders grow on family farms\nEstates grow on larger farms",
          value: "10% of the price",
        },
        {
          name: "Exporting",
          detail: "Traders sell via brokers\nCo-ops sell direct to roasters",
          value: "6% of the price",
        },
        {
          name: "Roasting",
          detail: "Specialists roast single origins\nCommercial roasters blend at scale",
          value: "24% of the price",
        },
        {
          name: "Retailing",
          detail: "Cafés brew and serve each cup\nShops sell bags to households",
          value: "60% of the price",
        },
      ],
      { min: 2, max: 11 },
    ),
    support: text(
      "**Across every stage:** fair-trade certification and bean tracing",
      'text for one band across every stage, or "" for none',
    ),
    focus: text("Retailing", 'text matching the stage the title is about, or "" to light every stage'),
    marker: itemOrder(),
  },
  variants: [],
  forms: ["one line", "two lines"],
  build: ({ stages, support, focus, marker }, kit, form) => {
    const names = checked(stages)
    const lit = focusIn("value-chain", focus.trim(), names)
    const valued = stages.some(({ value }) => value.trim() !== "")
    const keys = keysOf(names)
    const band: readonly Child[] =
      support.trim() === ""
        ? []
        : [
            kit.part(
              "card",
              { name: "Support" },
              {
                sizing: { w: "fill", h: "hug" },
                layout: { mode: "row", gap: 0, padding: inset, align: "center-left" },
                children: [kit.part("label", { name: "Support words", text: support, align: "center" })],
              },
            ),
          ]
    return {
      type: "frame",
      name: "Value chain",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
      },
      children: [
        ...band,
        {
          type: "frame",
          name: "Chain",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "grid",
              columns: names.map(() => ({ fr: 1 })),
              rows: ["hug"],
              gap: "{gap.related}",
              padding: flat,
            },
          },
          children: names.flatMap((name, at) =>
            header(kit, name, keys[at]!, at, {
              lit: name === lit,
              height: heights[form],
              wideStages: names.length <= rules.roomyStages,
            }),
          ),
        },
        rowOf(
          "Details",
          stages.map((stage, at) => detail(kit, stage, keys[at]!, valued, marker)),
        ),
      ],
    }
  },
})
