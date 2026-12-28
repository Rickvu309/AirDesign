import { embeddedPng, embeddedPngLimits } from "./embedded-png.js"
import {
  type Reader,
  boolean,
  finite,
  list,
  literal,
  matching,
  object,
  oneOf,
  reject,
  rememberExpectation,
  shaped,
  variant,
  words,
} from "./read-kit.js"

const signedColorVars = ["positive", "negative", "total"] as const

export const paletteColorVars = [
  "text",
  "background",
  "text2",
  "background2",
  "accent1",
  "accent2",
  "accent3",
  "accent4",
  "accent5",
  "accent6",
  "link",
] as const
export const colorVars = [...paletteColorVars, ...signedColorVars] as const
export type ColorVar = (typeof colorVars)[number]
export type Hex = `#${string}`
export type IntentColor = ColorVar | `${ColorVar}${"+" | "-"}${number}` | Hex
export type Px = number
export type Sides = { readonly t: Px; readonly r: Px; readonly b: Px; readonly l: Px }
export type Color = Hex | { readonly var: ColorVar; readonly tint?: number }

export type ImagePaint = {
  readonly kind: "image"
  readonly asset: string
  readonly fit: "fill" | "fit" | "crop" | "tile"
  readonly crop?: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly filters?: { readonly exposure?: number; readonly contrast?: number; readonly saturation?: number }
  readonly recolor?: Color
}
export type GradientStop<C = Color> = { readonly at: number; readonly color: C; readonly opacity?: number }
export type GradientPlace = {
  readonly center?: { readonly x: number; readonly y: number }
  readonly radius?: { readonly x: number; readonly y: number }
}
export type Paint = (
  | { readonly kind: "solid"; readonly color: Color }
  | ({
      readonly kind: "gradient"
      readonly shape: "linear" | "radial"
      readonly angle: number
      readonly stops: readonly GradientStop[]
    } & GradientPlace)
  | ImagePaint
) & { readonly opacity?: number; readonly visible?: boolean }

export type StrokeStyle = {
  readonly weight: Px
  readonly align: "inside" | "center" | "outside"
  readonly dash: "solid" | "dash" | "dot"
  readonly sides?: Partial<Sides>
}

export const effectStyleNames = ["soft", "lifted", "glow"] as const
export type EffectStyleName = (typeof effectStyleNames)[number]
export type Effect =
  | {
      readonly kind: "dropShadow" | "innerShadow"
      readonly color: Color
      readonly opacity?: number
      readonly x: Px
      readonly y: Px
      readonly blur: Px
      readonly spread: Px
    }
  | { readonly kind: "layerBlur" | "backgroundBlur"; readonly radius: Px }

export const px = (min = -1_000_000, max = 1_000_000): Reader<Px> => finite(min, max)
export const size: Reader<Px> = px(0)

const hexText = matching(/^#[0-9a-fA-F]{6}$/, 7, { code: "hex" })
export const readHex: Reader<Hex> = (raw) => hexText(raw).toLowerCase() as Hex
rememberExpectation(readHex, { code: "hex" })

const readColorVar = object({ var: literal(colorVars) }, { tint: finite(-1, 1) })
const readAnyColor = oneOf<Color>(readHex, readColorVar)
const readVarColor = oneOf<Color>(readColorVar)
export const readColor: Reader<Color> = shaped(
  (raw) => (typeof raw === "object" && raw !== null ? readVarColor(raw) : readAnyColor(raw)),
  readAnyColor,
)

export const readSides: Reader<Sides> = object({ t: size, r: size, b: size, l: size })

const fraction = finite(0, 1)
const filter = finite(-1, 1)
export const gradientRange = { center: [-10, 10], radius: [0.001, 100] } as const
const reach = finite(...gradientRange.center)
const spread = finite(...gradientRange.radius)
const onPaint = { opacity: fraction, visible: boolean }

const shortAsset = words(128, 1)
const readAsset: Reader<string> = shaped((raw) => {
  if (typeof raw !== "string" || !raw.startsWith("data:")) return shortAsset(raw)
  if (raw.length > embeddedPngLimits.chars) return reject("limit")
  return embeddedPng(raw) === null ? reject() : raw
}, shortAsset)

export const readPaint: Reader<Paint> = variant("kind", {
  solid: object({ color: readColor }, onPaint),
  gradient: object(
    {
      shape: literal(["linear", "radial"]),
      angle: finite(-3600, 3600),
      stops: list(object({ at: fraction, color: readColor }, { opacity: fraction }), 16, 2),
    },
    { ...onPaint, center: object({ x: reach, y: reach }), radius: object({ x: spread, y: spread }) },
  ),
  image: object(
    { asset: readAsset, fit: literal(["fill", "fit", "crop", "tile"]) },
    {
      ...onPaint,
      crop: object({ x: fraction, y: fraction, w: fraction, h: fraction }),
      filters: object({}, { exposure: filter, contrast: filter, saturation: filter }),
      recolor: readColor,
    },
  ),
})

export const readStrokeStyle: Reader<StrokeStyle> = object(
  { weight: size, align: literal(["inside", "center", "outside"]), dash: literal(["solid", "dash", "dot"]) },
  { sides: object({}, { t: size, r: size, b: size, l: size }) },
)

const shadow = object({ color: readColor, x: px(), y: px(), blur: size, spread: px() }, { opacity: fraction })
const blur = object({ radius: size })

const readEffect: Reader<Effect> = variant("kind", {
  dropShadow: shadow,
  innerShadow: shadow,
  layerBlur: blur,
  backgroundBlur: blur,
})

export const readEffectList: Reader<readonly Effect[]> = list(readEffect, 8)
