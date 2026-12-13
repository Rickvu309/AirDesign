import art from "./art.json" with { type: "json" }
import { type Loft, type Trim, bySide, loftOf } from "./body.js"
import type { Paint } from "./ink.js"

export type Outfit = {
  readonly widen: Readonly<Record<string, number>>
  readonly paint: Readonly<Record<string, Paint>>
  readonly lofts: readonly Loft[]
  readonly trims: readonly Trim[]
}

type Raw = Readonly<Record<string, unknown>>

export type OutfitName = keyof typeof art.outfits
export const outfitNames = Object.keys(art.outfits) as readonly OutfitName[]

export function outfitOf(name: OutfitName): Outfit {
  const raw = art.outfits[name]
  return {
    widen: raw.widen as Readonly<Record<string, number>>,
    paint: raw.paint as Readonly<Record<string, Paint>>,
    lofts: bySide(raw.lofts as readonly Raw[]).map(loftOf),
    trims: bySide(raw.trims as readonly Raw[]) as unknown as readonly Trim[],
  }
}
