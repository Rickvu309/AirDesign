import { choice, focusIn, items, text, keysOf } from "../block-props.js"
import type { Child, LayoutProps } from "../block-tree.js"
import { signs } from "../parts/operator.js"
import { defineBlock } from "./define-block.js"

const joins = { "×": "Times", "+": "Plus", "−": "Minus", "÷": "Over" } as const
const hug = { w: "hug", h: "hug" } as const
const none = { t: 0, r: 0, b: 0, l: 0 } as const
const inset = { t: "{inset.card}", r: "{inset.card}", b: "{inset.card}", l: "{inset.card}" } as const

type Form = "row" | "result below" | "stacked"
type Places = {
  readonly root: LayoutProps
  readonly term: (at: number) => LayoutProps
  readonly join: (at: number) => LayoutProps
  readonly equals: LayoutProps
  readonly result: LayoutProps
}

function placesOf(form: Form, count: number): Places {
  const across = count * 2 - 1
  if (form === "row")
    return {
      root: { layout: { mode: "row", gap: "{space.200}", padding: none, align: "top-left" } },
      term: () => ({}),
      join: () => ({}),
      equals: {},
      result: {
        sizing: { w: "hug", h: "fill" },
        layout: {
          mode: "column",
          gap: "{space.100}",
          padding: inset,
          align: "top-left",
        },
      },
    }
  if (form === "result below")
    return {
      root: {
        layout: {
          mode: "grid",
          columns: Array.from({ length: across }, (_, at) => (at % 2 === 0 ? { fr: 1 } : "hug")),
          rows: ["hug"],
          gap: "{space.200}",
          padding: none,
        },
      },
      term: (at) => ({ cell: { row: 0, col: at * 2 } }),
      join: (at) => ({ cell: { row: 0, col: at * 2 - 1 } }),
      equals: { sizing: { w: "fill", h: "hug" }, cell: { row: 1, col: 0, colSpan: across } },
      result: {
        sizing: { w: "fill", h: "hug" },
        cell: { row: 2, col: 0, colSpan: across },
        layout: { mode: "column", gap: "{space.100}", padding: none, align: "top-center" },
      },
    }
  return {
    root: {
      layout: { mode: "grid", columns: ["hug", { fr: 1 }], rows: ["hug"], gap: "{space.200}", padding: none },
    },
    term: (at) => ({ cell: { row: at, col: 1 } }),
    join: (at) => ({ cell: { row: at, col: 0 } }),
    equals: { cell: { row: count, col: 0 } },
    result: {
      cell: { row: count, col: 1 },
      layout: {
        mode: "column",
        gap: "{space.100}",
        padding: { t: 0, r: 0, b: 0, l: "{inset.card}" },
        align: "top-left",
      },
    },
  }
}

export const driverEquation = defineBlock({
  name: "driver-equation",
  need: "explain",
  purpose: "Explain a result's drivers.",
  guidance:
    "Name what each term counts and give its value and change in its note. In a narrow box the result moves below the terms. Narrower still, the terms stack.",
  layout: "sequence",
  minimum: {
    row: { w: "{sizing.driverEquation.minimum.row.w}" },
    "result below": { w: "{sizing.driverEquation.minimum.resultBelow.w}" },
    stacked: { w: "{sizing.driverEquation.minimum.stacked.w}" },
  },
  props: {
    drivers: items(
      ["name", "note"],
      [
        { name: "Stores", note: "120, nine opened this year" },
        { name: "Visits", note: "40K a store each year, flat" },
        { name: "Spend", note: "$20 a visit, up 6%" },
      ],
      { min: 2, max: 4 },
    ),
    sign: choice(
      signs.filter((each) => each !== "="),
      "×",
    ),
    result: text("Revenue"),
    resultNote: text("$96M, up 15%"),
    focus: text("Visits"),
  },
  variants: [],
  forms: ["row", "result below", "stacked"],
  build: ({ drivers, sign, result, resultNote, focus }, kit, form) => {
    const lit = focusIn(
      "driver-equation",
      focus,
      drivers.map(({ name }) => name),
    )
    const places = placesOf(form, drivers.length)
    const keys = keysOf(drivers.map(({ name }) => name))
    const terms = drivers.flatMap(({ name, note }, at): Child[] => [
      ...(at === 0
        ? []
        : [kit.part("operator", { name: `${joins[sign]}: ${keys[at - 1]!} to ${keys[at]!}`, sign }, places.join(at))]),
      kit.part(
        "node",
        { name: `Driver: ${keys[at]!}`, treatment: "card", emphasis: name === lit ? "emphasised" : "default" },
        {
          sizing: { w: "fill", h: "fill" },
          ...places.term(at),
          layout: {
            mode: "column",
            gap: "{space.100}",
            padding: inset,
            align: "top-left",
          },
          children: [
            kit.part("label", { name: "Name", text: name, size: "heading" }),
            kit.part("caption", { name: "Note", text: note }),
          ],
        },
      ),
    ])
    const boxed = form === "row"
    const textPlace = { sizing: hug }
    const resultParts = [
      kit.part(
        "big-number",
        {
          name: "Name",
          text: result,
          size: "small",
          figures: "default",
          emphasis: boxed ? "emphasised" : "default",
        },
        textPlace,
      ),
      resultNote.trim() === ""
        ? kit.part("caption", { name: "Note", text: resultNote }, textPlace)
        : kit.part("delta", { name: "Note", comparison: resultNote }, textPlace),
    ]
    return {
      type: "frame",
      name: "Driver equation",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        ...places.root,
      },
      children: [
        ...terms,
        kit.part("operator", { name: "Equals", sign: "=" }, places.equals),
        boxed
          ? kit.part("node", { name: "Result", treatment: "card" }, { ...places.result, children: resultParts })
          : {
              type: "frame",
              name: "Result",
              props: { sizing: { w: "hug", h: "fill" }, ...places.result },
              children: resultParts,
            },
      ],
    }
  },
})
