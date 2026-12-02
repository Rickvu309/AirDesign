import { choice, counts, emphasis, emphases, list, reference, text, type Property } from "../block-props.js"
import { plotPart } from "../block-tree.js"
import { number } from "../number-property.js"
import { definePart } from "./define-part.js"
import { axisSides, tickMarks, tickSpacing } from "./tick.js"

type Tick = { readonly at: number; readonly text: string | null; readonly gridline?: boolean }
const position = number(0, "a position in the plot scale")
const printed = text("")
const tickEntry: Property<Tick> = {
  type: "{ at, text, gridline? }, with null text to omit the label",
  default: { at: 0, text: "0" },
  accepts: (value): value is Tick =>
    typeof value === "object" &&
    value !== null &&
    "at" in value &&
    position.accepts(value.at) &&
    "text" in value &&
    (value.text === null || printed.accepts(value.text)) &&
    (!("gridline" in value) || typeof value.gridline === "boolean"),
}

const span: Property<readonly [number, number] | null> = {
  type: "a [from, to] plot span, or null for the full plot",
  default: null,
  accepts: (value): value is readonly [number, number] | null =>
    value === null ||
    (Array.isArray(value) && value.length === 2 && position.accepts(value[0]) && position.accepts(value[1])),
}

const limits = counts({ ticks: 64 })
const edges = { left: "start", right: "end", top: "start", bottom: "end" } as const

export const valueAxis = definePart({
  name: "value-axis",
  group: "scale",
  tier: "compound",
  props: {
    name: text(""),
    ticks: list(tickEntry, [tickEntry.default], limits.ticks),
    side: choice(axisSides, "left"),
    at: reference(null, "a cross-axis plot position, or null for the edge"),
    gridlines: choice(["none", "nonzero", "all"], "none"),
    baseline: choice(["none", ...emphases], "none"),
    baselineAt: reference(null, "a cross-axis baseline position, or null to follow the ticks"),
    baselineSpan: span,
    spacing: choice(tickSpacing, "outside"),
    mark: choice(tickMarks, "none"),
    emphasis,
  },
  variants: emphases,
  settings: { baselineWeight: "{part.value-axis.baselineWeight}" },
  build: (
    { name, ticks, side, at, gridlines, baseline, baselineAt, baselineSpan, spacing, mark, emphasis },
    { baselineWeight },
    kit,
  ) => {
    const axis = name || side + " axis"
    const vertical = side === "left" || side === "right"
    const edge = at ?? edges[side]
    const children = ticks.flatMap(({ at, text, gridline }, i) => {
      const hasLine = gridline ?? (gridlines === "all" || (gridlines === "nonzero" && at !== 0))
      const index = String(i + 1)
      return [
        ...(hasLine
          ? [
              kit.part(
                "gridline",
                { name: `${axis} gridline ${index}`, orientation: vertical ? "horizontal" : "vertical" },
                { plot: vertical ? { y: at } : { x: at } },
              ),
            ]
          : []),
        ...(text === null
          ? []
          : [
              kit.part(
                "tick",
                { name: `${axis} tick ${index}`, text, side, spacing, mark, emphasis },
                { plot: vertical ? { x: edge, y: at } : { x: at, y: edge } },
              ),
            ]),
      ]
    })
    if (baseline !== "none") {
      const cross = baselineAt ?? edge
      const along = baselineSpan === null ? {} : vertical ? { y: baselineSpan } : { x: baselineSpan }
      children.push(
        kit.part(
          "reference-line",
          { name: `${axis} baseline`, orientation: vertical ? "vertical" : "horizontal", emphasis: baseline },
          {
            box: { x: 0, y: 0, w: baselineWeight, h: baselineWeight, rotation: 0, flipH: false, flipV: false },
            plot: { ...along, ...(vertical ? { x: cross } : { y: cross }) },
          },
        ),
      )
    }
    return plotPart(axis, children)
  },
})
