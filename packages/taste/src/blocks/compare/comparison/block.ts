import {
  advise,
  BlockPropertyError,
  choice,
  counts,
  focusIn,
  itemOrder,
  items,
  text,
  keysOf,
} from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, gridFrame, noPadding, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { titleMeaning, withTitle } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 2, most: 3, listed: 12 })
const box = { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false } as const
const sizing = { w: "fixed", h: "hug" } as const
const column = { mode: "column", gap: 0, padding: noPadding, align: "top-left" } as const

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
  evidence: ["Options or tradeoffs explained in words"],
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
      { min: 1, max: rules.listed, best: "2 to 3" },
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
    if (options.length < rules.fewest || options.length > rules.most)
      advise(
        "options",
        "block-count",
        options.length < rules.fewest
          ? "1 option leaves nothing to compare. Add the option it is weighed against, or use pros and cons."
          : `${String(options.length)} options are more than the ${String(rules.most)} a comparison reads well with. Put them in an options table.`,
      )
    const lit = focusIn(
      "comparison",
      focus,
      options.map(({ heading }) => heading),
    )
    const keys = keysOf(options.map(({ heading }) => heading))
    const titled = (body: LayoutFrame) => withTitle(kit, title, body, "regular")
    if (variant === "columns")
      return titled(
        rowFrame(
          "Comparison",
          { box, sizing, gap: "{space.1200}" },
          options.map(({ heading, points }, at) =>
            optionHeading(kit, heading, keys[at]!, lit, [
              kit.part("list-item", { name: "Points", text: points, marker }),
            ]),
          ),
        ),
      )

    const points = options.map(({ points }) =>
      points
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    )
    const count = Math.max(...points.map((lines) => lines.length))
    const rows = Array.from({ length: count }, (_, index) => index)
    return titled(
      gridFrame(
        "Comparison",
        {
          box,
          sizing,
          columns: [{ fr: 1 }, "hug", { fr: 1 }],
          rows: ["hug", ...rows.map(() => "hug" as const)],
          gap: "{space.300}",
        },
        [
          ...options.map(({ heading }, at) => optionHeading(kit, heading, keys[at]!, lit, [], at * 2)),
          columnFrame("Gutter", { cell: { row: 0, col: 1 }, sizing: { w: "hug", h: "fill" }, align: "center-center" }, [
            kit.part("operator", { name: "Versus", sign: "vs" }),
          ]),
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
      ),
    )
  },
})
