import { pastMost, choice, counts, focusIn, items, text, keysOf } from "../../../tree/index.js"
import {
  type Child,
  type LayoutFrame,
  type LayoutProps,
  columnFrame,
  gridFrame,
  originBox,
  rowFrame,
} from "../../../tree/index.js"
import { signs } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const joins = { "×": "Times", "+": "Plus", "−": "Minus", "÷": "Over" } as const
const hug = { w: "hug", h: "hug" } as const
const inset = { t: "{inset.card}", r: "{inset.card}", b: "{inset.card}", l: "{inset.card}" } as const
const rowInset = { ...inset, t: "{space.600}", b: "{space.600}" } as const

const rules = counts({ fewest: 2, most: 4 })

type Form = "row" | "result below" | "stacked"
type Places = {
  readonly frame: (children: readonly Child[]) => LayoutFrame
  readonly term: (at: number) => LayoutProps
  readonly join: (at: number) => LayoutProps
  readonly equals: LayoutProps
  readonly result: Parameters<typeof columnFrame<Child>>[1]
}

const place = { box: originBox("{layout.region.body.w}" as const, 0), sizing: { w: "fixed", h: "hug" } } as const

function placesOf(form: Form, count: number): Places {
  const across = count * 2 - 1
  if (form === "row")
    return {
      frame: (children) => rowFrame("Driver equation", { ...place, gap: "{space.200}" }, children),
      term: () => ({}),
      join: () => ({}),
      equals: {},
      result: {
        sizing: { w: "fill", h: "fill", minW: "{sizing.driverEquation.resultCard}" },
        gap: "{space.200}",
        padding: rowInset,
      },
    }
  if (form === "result below")
    return {
      frame: (children) =>
        gridFrame(
          "Driver equation",
          {
            ...place,
            columns: Array.from({ length: across }, (_, at) => (at % 2 === 0 ? { fr: 1 } : "hug")),
            rows: ["hug"],
            gap: "{space.200}",
          },
          children,
        ),
      term: (at) => ({ cell: { row: 0, col: at * 2 } }),
      join: (at) => ({ cell: { row: 0, col: at * 2 - 1 } }),
      equals: { sizing: { w: "fill", h: "hug" }, cell: { row: 1, col: 0, colSpan: across } },
      result: {
        sizing: { w: "fill", h: "hug" },
        cell: { row: 2, col: 0, colSpan: across },
        gap: "{space.100}",
        align: "top-center",
      },
    }
  return {
    frame: (children) =>
      gridFrame(
        "Driver equation",
        { ...place, columns: ["hug", { fr: 1 }], rows: ["hug"], gap: "{space.200}" },
        children,
      ),
    term: (at) => ({ cell: { row: at, col: 1 } }),
    join: (at) => ({ cell: { row: at, col: 0 } }),
    equals: { cell: { row: count, col: 0 } },
    result: {
      sizing: { w: "hug", h: "fill" },
      cell: { row: count, col: 1 },
      gap: "{space.100}",
      padding: { t: 0, r: 0, b: 0, l: "{inset.card}" },
    },
  }
}

export const driverEquation = defineBlock({
  name: "driver-equation",
  evidence: ["A result and its measured or possible drivers"],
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
      { min: rules.fewest, max: rules.most, deferMax: true },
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
    pastMost("drivers", drivers.length, rules.most, {
      things: "drivers",
      reads: "one equation",
      fix: "Multiply or add up the drivers that move together under one name.",
    })
    const places = placesOf(form, drivers.length)
    const boxed = form === "row"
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
            gap: boxed ? "{space.200}" : "{space.100}",
            padding: boxed ? rowInset : inset,
            align: "top-left",
          },
          children: [
            kit.part("label", { name: "Name", text: name, size: "heading" }),
            kit.part("caption", { name: "Note", text: note }),
          ],
        },
      ),
    ])
    const textPlace = boxed ? {} : { sizing: hug }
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
    const resultFrame = columnFrame("Result", places.result, resultParts)
    return places.frame([
      ...terms,
      kit.part("operator", { name: "Equals", sign: "=" }, places.equals),
      boxed
        ? kit.part(
            "node",
            { name: resultFrame.name, treatment: "card" },
            { ...resultFrame.props, children: resultParts },
          )
        : resultFrame,
    ])
  },
})
