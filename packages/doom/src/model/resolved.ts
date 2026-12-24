import type { Arrow, Geometry } from "./geometry.js"
import type { TableGeometry } from "./kinds.js"
import type { GradientPlace, GradientStop, ImagePaint, Hex, Px, StrokeStyle } from "./paint.js"
import type { PathBounds } from "./path-scale.js"
import type { Props } from "./props.js"

export type Box = Props["box"]
export type Point = { readonly x: Px; readonly y: Px }
export type Plate = { readonly x: Px; readonly y: Px; readonly w: Px; readonly h: Px }
export type LayoutBox = Box & { readonly fit?: GroupFit }
export type GroupFit = {
  readonly origin: Point
  readonly pivot: Point
}

export type ResolvedFace = {
  readonly family: string
  readonly weight: number
  readonly style: "normal" | "italic"
  readonly variations: string
}

export type ResolvedGlyph = {
  readonly id: number
  readonly cluster: number
  readonly x: Px
  readonly advance: Px
  readonly dx: Px
  readonly dy: Px
}

export type ResolvedRun = {
  readonly text: string
  readonly size: Px
  readonly font: string
  readonly bold: boolean
  readonly italic: boolean
  readonly underline: boolean
  readonly strike: boolean
  readonly color: Hex
  readonly tracking: Px
  readonly figures?: "tabular"
  readonly link?: string
  readonly face?: ResolvedFace
  readonly display?: string
  readonly glyphs?: readonly ResolvedGlyph[]
}

export type ResolvedLine = {
  readonly start: number
  readonly end: number
  readonly x: Px
  readonly y: Px
  readonly w: Px
  readonly h: Px
  readonly baseline?: Px
  readonly ink: Px
  readonly align: "left" | "center" | "right" | "justify"
  readonly runs: readonly ResolvedRun[]
  readonly locale?: string
  readonly direction?: "ltr" | "rtl"
  readonly pending?: boolean
  readonly label?: { readonly x: Px; readonly run: ResolvedRun }
}

export type ResolvedText = {
  readonly lines: readonly ResolvedLine[]
  readonly overflow?: "clip"
  readonly sourceLines?: readonly ResolvedLine[]
}

export type ResolvedPaint =
  | { readonly kind: "solid"; readonly color: Hex; readonly opacity: number }
  | ({
      readonly kind: "gradient"
      readonly shape: "linear" | "radial"
      readonly angle: number
      readonly stops: readonly GradientStop<Hex>[]
      readonly opacity: number
    } & GradientPlace)
  | (Omit<ImagePaint, "recolor"> & { readonly recolor?: Hex; readonly opacity: number })

export type ResolvedEffect =
  | {
      readonly kind: "dropShadow" | "innerShadow"
      readonly color: Hex
      readonly opacity: number
      readonly x: Px
      readonly y: Px
      readonly blur: Px
      readonly spread: Px
    }
  | { readonly kind: "layerBlur" | "backgroundBlur"; readonly radius: Px }

export type ResolvedGeometry =
  | { readonly kind: "rect" }
  | { readonly kind: "ellipse" }
  | { readonly kind: "preset"; readonly name: string; readonly adjust: readonly number[] }
  | (Extract<Geometry, { kind: "path" }> & { readonly bounds?: PathBounds })
  | TableGeometry
  | {
      readonly kind: "line"
      readonly from: Point
      readonly to: Point
      readonly points: readonly Point[]
      readonly route: "straight" | "elbow" | "curve"
      readonly arrows: readonly [Arrow, Arrow]
      readonly label?: Plate
      readonly over?: string
    }

export type Resolved = {
  readonly id: string
  readonly type: "frame" | "shape"
  readonly box: LayoutBox
  readonly opacity: number
  readonly fills: readonly ResolvedPaint[]
  readonly strokes: readonly ResolvedPaint[]
  readonly stroke: StrokeStyle | null
  readonly radius: readonly [Px, Px, Px, Px]
  readonly effects: readonly ResolvedEffect[]
  readonly geometry: ResolvedGeometry | null
  readonly text: ResolvedText | null
  readonly clip: boolean
  readonly mask: boolean
  readonly children: readonly Resolved[]
}
