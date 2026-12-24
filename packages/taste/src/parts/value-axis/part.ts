import { choice, counts, emphasis, emphases, keysOf, list, reference, text, type Property } from "../../tree/index.js"
import { type PartNode, plotPart, originBox, tickKey } from "../../tree/index.js"
import { number } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { axisSides, tickMarks, tickSpacing } from "../tick-marks.js"

type Tick = {
  readonly at: number
  readonly text: string | null
  readonly gridline?: boolean
  readonly name?: string
  readonly gridlineName?: string
  readonly key?: string
}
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
    (!("name" in value) || printed.accepts(value.name)) &&
    (!("gridlineName" in value) || printed.accepts(value.gridlineName)) &&
    (!("key" in value) || printed.accepts(value.key)) &&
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
    edge: choice(["near", "far"], "near"),
    at: reference(null, "a cross-axis plot position, or null for the edge"),
    gridlines: choice(["none", "nonzero", "all"], "none"),
    baseline: choice(["none", ...emphases], "none"),
    baselineAt: reference(null, "a cross-axis baseline position, or null to follow the ticks"),
    baselineSpan: span,
    baselineName: text(""),
    baselineAlign: choice(["center", "below", "before", "after"], "center"),
    spacing: choice(tickSpacing, "outside"),
    mark: choice(tickMarks, "none"),
    emphasis,
  },
  variants: emphases,
  settings: { baselineWeight: "{part.value-axis.baselineWeight}" },
  build: (
    {
      name,
      ticks,
      side,
      edge: end,
      at,
      gridlines,
      baseline,
      baselineAt,
      baselineSpan,
      baselineName,
      baselineAlign,
      spacing,
      mark,
      emphasis,
    },
    { baselineWeight },
    kit,
  ) => {
    const axis = name || side + " axis"
    const vertical = side === "left" || side === "right"
    const edge = at ?? (end === "near" ? edges[side] : edges[side] === "start" ? "end" : "start")
    const keys = keysOf(ticks.map(({ at, key }) => key ?? tickKey(at)))
    const keyed = (part: PartNode, role: string, i: number): PartNode =>
      ticks[i]!.text === null ? part : { ...part, key: JSON.stringify([axis, role, keys[i]!]) }
    const children = ticks.flatMap(({ at, text, gridline, name, gridlineName }, i) => {
      const hasLine = gridline ?? (gridlines === "all" || (gridlines === "nonzero" && at !== 0))
      const index = String(i + 1)
      return [
        ...(hasLine
          ? [
              keyed(
                kit.part(
                  "gridline",
                  {
                    name: gridlineName ?? `${axis} gridline ${index}`,
                    orientation: vertical ? "horizontal" : "vertical",
                  },
                  { plot: vertical ? { y: at } : { x: at } },
                ),
                "gridline",
                i,
              ),
            ]
          : []),
        ...(text === null
          ? []
          : [
              keyed(
                kit.part(
                  "tick",
                  { name: name ?? `${axis} tick ${index}`, text, side, spacing, mark, emphasis },
                  { plot: vertical ? { x: edge, y: at } : { x: at, y: edge } },
                ),
                "tick",
                i,
              ),
            ]),
      ]
    })
    if (baseline !== "none") {
      const cross = baselineAt ?? edge
      const along = baselineSpan === null ? {} : vertical ? { y: baselineSpan } : { x: baselineSpan }
      const align =
        baselineAlign === "center"
          ? {}
          : baselineAlign === "below"
            ? { align: "top-center" as const }
            : {
                align: vertical
                  ? baselineAlign === "before"
                    ? ("center-right" as const)
                    : ("center-left" as const)
                  : baselineAlign === "before"
                    ? ("bottom-center" as const)
                    : ("top-center" as const),
              }
      children.push(
        kit.part(
          "reference-line",
          {
            name: baselineName || `${axis} baseline`,
            orientation: vertical ? "vertical" : "horizontal",
            emphasis: baseline,
          },
          {
            box: originBox(baselineWeight, baselineWeight),
            plot: { ...along, ...align, ...(vertical ? { x: cross } : { y: cross }) },
          },
        ),
      )
    }
    return plotPart(axis, children)
  },
})
