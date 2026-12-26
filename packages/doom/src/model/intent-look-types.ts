import type { IntentEnd } from "./intent-end.js"
import type { IntentInsert } from "./intent-insert.js"
import type { InnerLook } from "./intent-inner-shadow.js"
import type { SlideLook } from "./intent-slide-look.js"
import type { WeightName } from "./painted-face.js"
import type { Arrow } from "./geometry.js"
import type { Align9, Cell, Sizing, Track } from "./layout.js"
import type { EffectStyleName, IntentColor, Px, Sides } from "./paint.js"
import type { CropSides } from "./picture-crop.js"
import type { Para, TextStyleName } from "./text.js"

export type IntentGradient = {
  readonly gradient: readonly IntentColor[]
  readonly stops?: readonly number[]
  readonly angle?: number
  readonly radial?: boolean
  readonly opacities?: readonly number[]
  readonly center?: readonly [number, number]
  readonly radius?: readonly [number, number]
  readonly opacity?: number
}
export type IntentPaint =
  | IntentColor
  | { readonly color: IntentColor; readonly opacity?: number }
  | { readonly image: string; readonly fit?: "fill" | "fit" | "tile"; readonly opacity?: number }
  | IntentGradient
export type IntentFill = IntentPaint | "none" | readonly IntentPaint[]
export type IntentTracks = number | readonly Track[]
export type IntentBox = {
  readonly x: Px
  readonly y: Px
  readonly w: Px
  readonly h: Px
  readonly rotation?: number
}
export type IntentRange = {
  readonly find: string
  readonly nth?: number
} & Pick<
  IntentLook,
  "color" | "size" | "font" | "weight" | "letterSpacing" | "case" | "italic" | "underline" | "strike"
> & {
    readonly align?: Para["align"]
  }
export type IntentLook = {
  readonly d?: string
  readonly fillStroke?: boolean
  readonly fill?: IntentFill
  readonly stroke?: IntentColor | "none"
  readonly strokeWidth?: Px
  readonly color?: IntentColor
  readonly radius?: Px | readonly [Px, Px, Px, Px]
  readonly strokeSides?: Partial<Sides> | "none"
  readonly effect?: EffectStyleName | "none"
  readonly effectOpacity?: number
  readonly link?: string | "none"
  readonly clip?: boolean
  readonly mask?: boolean
  readonly opacity?: number
  readonly text?: string
  readonly insert?: IntentInsert
  readonly ranges?: readonly IntentRange[]
  readonly language?: string
  readonly textStyle?: TextStyleName
  readonly resize?: "widthAndHeight" | "height" | "fixed"
  readonly align?: "left" | "center" | "right" | "justify" | Align9
  readonly layout?: "row" | "column" | "grid" | "none"
  readonly columns?: IntentTracks
  readonly rows?: IntentTracks
  readonly wrap?: boolean
  readonly sizing?: Partial<Sizing>
  readonly cell?: Cell | "none"
  readonly gap?: Px
  readonly padding?: Px | Sides
  readonly icon?: string
  readonly arrow?: boolean | Arrow
  readonly startArrow?: Arrow
  readonly from?: IntentEnd
  readonly to?: IntentEnd
  readonly route?: "straight" | "elbow" | "curve"
  readonly lane?: Px
  readonly labelAt?: number
  readonly box?: Partial<IntentBox>
  readonly name?: string
  readonly hidden?: boolean
  readonly locked?: boolean
  readonly size?: Px
  readonly font?: string
  readonly weight?: WeightName
  readonly lineHeight?: number
  readonly letterSpacing?: Px
  readonly case?: "none" | "upper" | "lower" | "title"
  readonly italic?: boolean
  readonly underline?: boolean
  readonly strike?: boolean
  readonly dash?: "solid" | "dash" | "dot"
  readonly fit?: "fill" | "fit" | "crop" | "tile"
  readonly crop?: CropSides
  readonly recolor?: IntentColor | "none"
  readonly shape?: string
  readonly adjust?: Readonly<Record<string, number>>
  readonly rotation?: number
  readonly flip?: "none" | "h" | "v" | "hv"
  readonly notes?: string
} & SlideLook &
  InnerLook
