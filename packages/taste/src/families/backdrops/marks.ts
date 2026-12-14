import type { Flat, Point } from "./camera.js"
import { backdropFacts as f } from "./facts.js"

export const sides = ["near", "far", "left", "right"] as const
export type Side = (typeof sides)[number]
export type Paint = "paper" | "haze" | "mist" | "tone" | "shade" | "ink"
export type Time = "day" | "dusk" | "night"

export type Face = {
  readonly kind: "face"
  readonly points: readonly Point[]
  readonly fill: Paint
  readonly edges: "each" | "ring" | "none"
  readonly fine?: true
  readonly line?: "thin" | "quiet"
  readonly cast?: true
}
export type Line = {
  readonly kind: "line"
  readonly points: readonly Point[]
  readonly fine?: true
  readonly pair?: number
}
export type Mark = Face | Line

export const solidKinds = ["building", "box", "shelf", "desk", "chair", "bed", "cabinet", "stool", "screen"] as const
export const kinds = [
  ...solidKinds,
  "stairs",
  "fence",
  "pole",
  "road",
  "tiles",
  "tracks",
  "lights",
  "room",
  "roof",
  "awning",
  "pot",
  "lantern",
  "lamp",
  "lanterns",
  "beams",
  "gate",
  "shape",
  "water",
  "field",
  "path",
] as const
export type Kind = (typeof kinds)[number]

export type Thing = {
  readonly kind: Kind
  readonly name: string
  readonly at: Point
  readonly size: Point
  readonly windows?: Flat
  readonly door?: Side
  readonly front?: Side
  readonly wall?: Side
  readonly board?: Side
  readonly steps?: number
  readonly every?: number
  readonly lanes?: number
  readonly crossing?: number
  readonly grid?: Flat
  readonly shape?: string
  readonly values?: Readonly<Record<string, unknown>>
}

export const face = (points: readonly Point[], fill: Paint, edges: Face["edges"] = "each", line?: Face["line"]): Face =>
  line === undefined ? { kind: "face", points, fill, edges } : { kind: "face", points, fill, edges, line }
export const line = (points: readonly Point[], fine?: true): Line =>
  fine === undefined ? { kind: "line", points } : { kind: "line", points, fine }
export const fineLine = (points: readonly Point[]) => line(points, true)
export const pairLine = (points: readonly Point[], pair: number): Line => ({ kind: "line", points, pair })

export const steps = (from: number, to: number, every: number, offset = 0) => {
  const found: number[] = []
  for (let at = from + offset; at <= to + f.slack; at += every) found.push(at)
  return found
}

export const flatRect = (x0: number, y0: number, x1: number, y1: number, z: number): readonly Point[] => [
  [x0, y0, z],
  [x1, y0, z],
  [x1, y1, z],
  [x0, y1, z],
]
