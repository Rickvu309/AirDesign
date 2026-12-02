import {
  BlockPropertyError,
  blockRules,
  choice,
  focusIn,
  type Item,
  items,
  keysOf,
  text,
  counts,
} from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 3, most: 10 })
const heights = { "one line": "short", "two lines": "regular" } as const

type Stage = Item<"name" | "detail" | "value">
type Marker = (typeof markers)[number]

const markers = ["bullet", "number"] as const

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const gutter = { t: 0, r: "{gap.group}", b: 0, l: 0 } as const
const inset = { t: "{inset.text}", r: "{inset.text}", b: "{inset.text}", l: "{inset.text}" } as const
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

function detail(kit: Kit, { detail: said, value }: Stage, key: string, valued: boolean, marker: Marker): Child {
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
            kit.part("header", {
              name: `Value: ${key}`,
              text: value.trim() === "" ? notMeasured : value,
              size: "smaller",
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
    "List three to ten stages in the order value is added, first input first, each named in the same form, with what happens there as detail, one item per line. Items are numbered as steps in order; set marker to bullet when their order does not matter. When the point is where value is added or lost, give every stage its value, cost or share; a stage left without one reads Not measured. Put anything that spans every stage, such as a support activity or a cross-cutting issue, in support: it is drawn as one band across the chain, not as a stage. Set focus to the stage the title is about. Use a process flow for one team's steps, phases for a programme in time, and a stage gate when decisions sit between the stages.",
  layout: "sequence",
  minimum: blockRules({ w: 1140 }),
  props: {
    stages: items(
      ["name", "detail", "value"],
      [
        {
          name: "Growing",
          detail: "Smallholders pick the ripe cherries\nCo-ops dry and sort the beans",
          value: "10% of the price",
        },
        {
          name: "Exporting",
          detail: "Mills hull and grade the beans\nTraders ship green coffee in bulk",
          value: "6% of the price",
        },
        {
          name: "Roasting",
          detail: "Roasters blend and roast the beans\nPackers seal the bags for shops",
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
    marker: choice(markers, "number"),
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
        rowOf(
          "Chain",
          names.map((name, at) =>
            kit.part("chevron", {
              name: `Stage: ${keys[at]!}`,
              text: name,
              tail: at === 0 ? "flat" : "notched",
              tone: "light",
              height: heights[form],
              emphasis: name === lit ? "emphasised" : "default",
            }),
          ),
        ),
        rowOf(
          "Details",
          stages.map((stage, at) => detail(kit, stage, keys[at]!, valued, marker)),
        ),
      ],
    }
  },
})
