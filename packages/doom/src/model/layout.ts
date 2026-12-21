import type { Px, Sides } from "./paint.js"
import { px, readSides, size } from "./paint.js"
import {
  type Reader,
  boolean,
  finite,
  integer,
  list,
  literal,
  object,
  oneOf,
  pair,
  reject,
  shaped,
  variant,
} from "./read-kit.js"

export type Track = { readonly fr: number } | { readonly px: Px } | "hug"
export type Align9 = `${"top" | "center" | "bottom"}-${"left" | "center" | "right"}`
export type Scale =
  | { readonly kind: "band"; readonly count: number; readonly share: number; readonly max?: Px }
  | { readonly kind: "linear"; readonly min: number; readonly max: number }
export type Layout =
  | { readonly mode: "none" }
  | {
      readonly mode: "row" | "column"
      readonly gap: Px
      readonly padding: Sides
      readonly align: Align9
      readonly wrap?: boolean
    }
  | {
      readonly mode: "grid"
      readonly columns: readonly Track[]
      readonly rows: readonly Track[]
      readonly gap: Px
      readonly padding: Sides
    }
  | { readonly mode: "plot"; readonly x: Scale; readonly y: Scale; readonly padding: Sides }
  | {
      readonly mode: "graph"
      readonly direction: "right" | "down"
      readonly arrange: "tree" | "ranks"
      readonly ranks?: readonly Track[]
      readonly rankGap: Px
      readonly gap: Px
      readonly padding: Sides
    }
export type Sizing = {
  readonly w: "fixed" | "hug" | "fill"
  readonly h: "fixed" | "hug" | "fill"
  readonly minW?: Px
  readonly maxW?: Px
  readonly minH?: Px
  readonly maxH?: Px
}
export type Cell = { readonly row: number; readonly col: number; readonly rowSpan?: number; readonly colSpan?: number }
export type AxisPlace = number | readonly [number, number] | "start" | "end"
export type GraphPlace = { readonly rank: number; readonly span?: number; readonly heading?: boolean }
export type PlotPlace = {
  readonly x?: AxisPlace
  readonly y?: AxisPlace
  readonly align?: Align9
  readonly offset?: { readonly x?: Px; readonly y?: Px }
  readonly between?: "centres" | "marks"
}

export const readTrack: Reader<Track> = oneOf<Track>(
  object({ fr: finite(0.01, 1_000) }),
  object({ px: size }),
  literal(["hug"]),
)

export const readAlign: Reader<Align9> = literal<Align9>([
  "top-left",
  "top-center",
  "top-right",
  "center-left",
  "center-center",
  "center-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
])

const datumLimit = 1e15
const datum = finite(-datumLimit, datumLimit)

const readLinearPair = object({ min: datum, max: datum })

const readLinear: Reader<{ readonly min: number; readonly max: number }> = shaped((raw) => {
  const scale = readLinearPair(raw)
  return scale.min < scale.max && Number.isFinite((4 * datumLimit) / (scale.max - scale.min)) ? scale : reject()
}, readLinearPair)

const readScale: Reader<Scale> = variant("kind", {
  band: object({ count: integer(1, 1_000), share: finite(0, 1) }, { max: size }),
  linear: readLinear,
})

const flow = object({ gap: size, padding: readSides, align: readAlign }, { wrap: boolean })

export const readLayout: Reader<Layout> = variant("mode", {
  none: object({}),
  row: flow,
  column: flow,
  grid: object({ columns: list(readTrack, 24, 1), rows: list(readTrack, 64, 1), gap: size, padding: readSides }),
  plot: object({ x: readScale, y: readScale, padding: readSides }),
  graph: object(
    {
      direction: literal(["right", "down"] as const),
      arrange: literal(["tree", "ranks"] as const),
      rankGap: size,
      gap: size,
      padding: readSides,
    },
    { ranks: list(readTrack, 64, 1) },
  ),
})

export const sizeMode = literal(["fixed", "hug", "fill"] as const)

const readSizes = object({ w: sizeMode, h: sizeMode }, { minW: size, maxW: size, minH: size, maxH: size })

export const readSizing: Reader<Sizing> = shaped((raw) => {
  const sizing = readSizes(raw)
  const { minW = 0, maxW = Infinity, minH = 0, maxH = Infinity } = sizing
  return minW <= maxW && minH <= maxH ? sizing : reject()
}, readSizes)

export const readCell: Reader<Cell> = object(
  { row: integer(0, 999), col: integer(0, 999) },
  { rowSpan: integer(1, 1_000), colSpan: integer(1, 1_000) },
)

const readAxisPlace: Reader<AxisPlace> = oneOf<AxisPlace>(datum, pair(datum), literal(["start", "end"]))

export const readPlotPlace: Reader<PlotPlace> = object(
  {},
  {
    x: readAxisPlace,
    y: readAxisPlace,
    align: readAlign,
    offset: object({}, { x: px(), y: px() }),
    between: literal(["centres", "marks"]),
  },
)

export const readGraphPlace: Reader<GraphPlace> = object(
  { rank: integer(0, 63) },
  { span: integer(1, 64), heading: boolean },
)
