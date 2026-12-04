import { BlockPropertyError, choice, focusIn, itemOrder, items, text, keysOf } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { titleMeaning, withTitle } from "./chart.js"
import { defineBlock } from "./define-block.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const box = { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false } as const
const sizing = { w: "fixed", h: "hug" } as const
const column = { mode: "column", gap: 0, padding: flat, align: "top-left" } as const

function optionHeading(
  kit: Kit,
  heading: string,
  key: string,
  focus: string,
  children: readonly Child[],
  col?: number,
) {
  return kit.part(
    "rule",
    { name: `Option: ${key}`, emphasis: heading === focus ? "emphasised" : "default" },
    {
      ...(col === undefined ? {} : { cell: { row: 0, col } }),
      sizing: { w: "fill", h: "hug" },
      layout: column,
      children: [
        kit.part(
          "titled-box",
          { name: "Option contents", treatment: "ruled" },
          {
            children: [kit.part("header", { name: "Heading", text: heading, size: "small" }), ...children],
          },
        ),
      ],
    },
  )
}

export const comparison = defineBlock({
  name: "comparison",
  need: "compare",
  purpose: "Compare options.",
  guidance:
    "Use the same points in the same order for two or three options. For versus, give two options: the current state first and the proposal second. Name each state in its heading. For four or more options, use a table.",
  layout: "grid",
  minimum: { w: "{sizing.comparison.minimum.w}" },
  props: {
    title: text("", titleMeaning),
    options: items(
      ["heading", "points"],
      [
        {
          heading: "Build",
          points: "Takes 14 months\nCosts $6.2M over three years\nKeeps the roadmap in house",
        },
        {
          heading: "Buy",
          points: "Takes 5 months\nCosts $8.9M over three years\nShares the roadmap with the vendor",
        },
      ],
      { min: 2, max: 3 },
    ),
    focus: text("Build"),
    marker: itemOrder(),
    variant: choice(["columns", "versus"], "columns"),
  },
  variants: ["versus"],
  build: ({ title, options, focus, marker, variant }, kit) => {
    if (variant === "versus" && options.length !== 2)
      throw new BlockPropertyError(
        "options",
        "comparison: versus needs two options, current first and proposed second.",
      )
    const lit = focusIn(
      "comparison",
      focus,
      options.map(({ heading }) => heading),
    )
    const keys = keysOf(options.map(({ heading }) => heading))
    const titled = (body: LayoutFrame) => withTitle(kit, title, body, "regular")
    if (variant === "columns")
      return titled({
        type: "frame",
        name: "Comparison",
        props: {
          box,
          sizing,
          layout: { mode: "row", gap: "{space.1200}", padding: flat, align: "top-left" },
        },
        children: options.map(({ heading, points }, at) =>
          optionHeading(kit, heading, keys[at]!, lit, [
            kit.part("list-item", { name: "Points", text: points, marker }),
          ]),
        ),
      })

    const points = options.map(({ points }) =>
      points
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    )
    const count = Math.max(...points.map((lines) => lines.length))
    const rows = Array.from({ length: count }, (_, index) => index)
    return titled({
      type: "frame",
      name: "Comparison",
      props: {
        box,
        sizing,
        layout: {
          mode: "grid",
          columns: [{ fr: 1 }, "hug", { fr: 1 }],
          rows: ["hug", ...rows.map(() => "hug" as const)],
          gap: "{space.300}",
          padding: flat,
        },
      },
      children: [
        ...options.map(({ heading }, at) => optionHeading(kit, heading, keys[at]!, lit, [], at * 2)),
        {
          type: "frame",
          name: "Gutter",
          props: {
            cell: { row: 0, col: 1 },
            sizing: { w: "hug", h: "fill" },
            layout: { mode: "column", gap: 0, padding: flat, align: "center-center" },
          },
          children: [kit.part("operator", { name: "Versus", sign: "vs" })],
        },
        ...rows.flatMap((index) =>
          options.map((_, at) =>
            kit.part(
              "list-item",
              {
                name: `Point ${String(index + 1)}: ${keys[at]!}`,
                text: points[at]?.[index] ?? "None",
                marker,
                ...(marker === "number" ? { startAt: index + 1 } : {}),
              },
              { cell: { row: index + 1, col: at * 2 } },
            ),
          ),
        ),
      ],
    })
  },
})
