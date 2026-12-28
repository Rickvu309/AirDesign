import type { Hex, ResolvedFace } from "@airdesign/doom"
import type { GlyphPaint } from "./glyph-paint.js"
import type { Now } from "./motion.js"

export type PlacedGlyph = { readonly id: number; readonly x: number; readonly y: number }

export type Area = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type TypePiece = {
  readonly face: ResolvedFace
  readonly size: number
  readonly color: Hex
  readonly glyphs: readonly PlacedGlyph[]
  readonly bars?: readonly Area[]
  readonly box: Area
  readonly now?: Now
  readonly clip?: Area
}

type ShapedGlyph = PlacedGlyph & { readonly cluster: number; readonly advance: number }

export type Shaped = { readonly glyphs: readonly ShapedGlyph[]; readonly wide: number }

export const emUnits = 1000

export type Typeface = {
  readonly shaped: (face: ResolvedFace, size: number, text: string, tracking?: number, figures?: "tabular") => Shaped
  readonly outline: (face: ResolvedFace, glyph: number) => string
  readonly paint: (face: ResolvedFace, glyph: number) => GlyphPaint | undefined
}
