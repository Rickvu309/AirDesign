import type { Stood } from "./space.ts"
import type { Spot, Thing } from "./spots.ts"

export type Size = "true" | "monument"

export type Judged = {
  readonly size: Size
  readonly thing: Thing
  readonly on: Stood["on"]
  readonly tilt: number
  readonly level: number
  readonly water: number
  readonly ground: number
  readonly spot: Spot | undefined
  readonly monument: boolean
}
export type Framed = {
  readonly fills: number
  readonly stretch: number
  readonly keeps: number
  readonly block: number
  readonly seen: number
  readonly smeared: number
}

export type Reason =
  | "water"
  | "sky"
  | "no-ground"
  | "no-room"
  | "straight-down"
  | "too-small"
  | "too-soft"
  | "blocked"
  | "close-up"
  | "only-ground"
  | "no-open-space"
  | "too-long"
  | "small-photo"

const looksUp = -12
const looksDown = 25
const straightDown = 62
const some = 0.03

export function whyNoSpot({ size, on, tilt, level, water, ground, spot }: Judged): Reason | undefined {
  if (level > some && water > 0.5 && (spot === undefined || ground < some)) return "water"
  if (spot !== undefined) return undefined
  if (tilt < looksUp && (size === "true" || level < some)) return "sky"
  if (size === "monument")
    return on === "table" ? "close-up" : tilt > looksDown && level > 0.4 ? "only-ground" : "no-open-space"
  return level < some ? "no-ground" : "no-room"
}

export function whyNotHere(spot: Spot, { fills, stretch, keeps, block, seen, smeared }: Framed): Reason | undefined {
  if (spot.steep > straightDown) return "straight-down"
  if (fills < 0.2 || stretch > 4.6 || keeps < 0.25) return "too-small"
  if (smeared > 0.03) return "too-soft"
  return block > 0.1 || seen < 0.9 ? "blocked" : undefined
}
