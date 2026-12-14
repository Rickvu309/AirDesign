import { pathSegments } from "@airdesign/doom"
import art from "./face.json" with { type: "json" }
import { fill, line } from "./head-art.js"
import { loop, type Stroke } from "./ink.js"
import type { Flat } from "./view.js"

export const faceNames = ["plain", "soft", "sharp", "bold", "long", "young", "lean", "broad", "fine"] as const
export type FaceName = (typeof faceNames)[number]
export const castFaces = faceNames.filter((name) => name !== "plain")

type NoseMark = "plain" | "dot" | "line" | "bridge"
type BrowShape = {
  readonly bulk: number
  readonly angle: number
  readonly drop: number
  readonly span: number
  readonly outline?: string
}
type Face = {
  readonly jaw: number
  readonly taper: number
  readonly chin: number
  readonly cheek: number
  readonly feature: number
  readonly brow: BrowShape
  readonly nose: NoseMark
  readonly mouth: number
  readonly spacing: number
  readonly eye: number
  readonly hollow: number
}

const arches = {
  thin: "M-.5 .055Q-.26 -.07 .04 -.015L.38 .02Q.44 .04 .34 .058Q0 .02 -.2 .012Q-.34 .02 -.5 .055Z",
  straight: "M-.58 .02L.42 .012Q.5 .04 .4 .072L-.54 .078Z",
  heavy: "M-.66 -.01L.5 -.02L.54 .15L-.64 .16Z",
}

const archOf = (name: string) => (name === "thin" || name === "straight" || name === "heavy" ? name : "")
const noseOf = (name: string): NoseMark => (name === "dot" || name === "line" || name === "bridge" ? name : "plain")

const drawn = (name: FaceName): Face => {
  const row = art.looks[name]
  const arch = archOf(row.arch)
  return {
    jaw: row.jaw,
    taper: row.taper,
    chin: row.chin,
    cheek: row.cheek,
    feature: row.feature,
    brow: {
      bulk: row.bulk,
      angle: row.angle,
      drop: row.drop,
      span: row.span,
      ...(arch === "" ? {} : { outline: arches[arch] }),
    },
    nose: noseOf(row.nose),
    mouth: row.mouth,
    spacing: row.spacing,
    eye: row.eye,
    hollow: row.hollow,
  }
}

export const faces: Readonly<Record<FaceName, Face>> = {
  plain: drawn("plain"),
  soft: drawn("soft"),
  sharp: drawn("sharp"),
  bold: drawn("bold"),
  long: drawn("long"),
  young: drawn("young"),
  lean: drawn("lean"),
  broad: drawn("broad"),
  fine: drawn("fine"),
}

export const faceOf = (name?: FaceName): Face => faces[name ?? "plain"]

const clamp01 = (n: number) => Math.max(0, Math.min(1, n))
const smooth = (t: number) => {
  const x = clamp01(t)
  return x * x * (art.bands.rise - 2 * x)
}

export function facePoint(x: number, y: number, face: Face, chinX: number, turn: number): readonly [number, number] {
  const {
    taperFrom,
    taperOver,
    cheekAt,
    cheekSpread,
    jawFrom,
    jawRise,
    jawTo,
    jawFall,
    jawReach,
    fullTurn,
    profileFade,
    chinFrom,
  } = art.bands
  const t = smooth((y - taperFrom) / taperOver)
  const tip = t * t
  const cheekBand = Math.exp(-((y - cheekAt) ** 2) / cheekSpread)
  const jawHold = smooth((y - jawFrom) / jawRise) * (1 - smooth((y - jawTo) / jawFall))
  const profile = clamp01(turn / fullTurn)
  const width = 1 - profile * profileFade
  const scale = 1 + width * face.cheek * cheekBand - face.taper * tip
  const extra = width * face.jaw * jawHold * jawReach
  const mid = chinX * smooth((y + 1 / 2) / 1)
  const side = x - mid
  const sign = side < 0 ? -1 : 1
  const abs = side < 0 ? -side : side
  return [mid + sign * (abs * scale + extra), y + face.chin * Math.max(0, y - chinFrom)]
}

const onCubic = (
  from: { readonly x: number; readonly y: number },
  c1: { readonly x: number; readonly y: number },
  c2: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
  t: number,
): Flat => {
  const u = 1 - t
  const rise = art.bands.rise
  const at = (a: number, b: number, c: number, e: number) =>
    u * u * u * a + rise * u * u * t * b + rise * u * t * t * c + t * t * t * e
  return [at(from.x, c1.x, c2.x, to.x), at(from.y, c1.y, c2.y, to.y)]
}

export function faceOutline(d: string, turn: number, move: (x: number, y: number) => Flat): string {
  const steps = art.bands.samples
  const raw: Flat[] = []
  let from: { readonly x: number; readonly y: number } | null = null
  for (const edge of pathSegments(d, true)) {
    if (edge.kind === "move") {
      from = edge.to
      continue
    }
    if (edge.kind === "close" || from === null) continue
    for (let i = 0; i < steps; i++) {
      const t = i / steps
      raw.push(
        edge.kind === "cubic"
          ? onCubic(from, edge.c1, edge.c2, edge.to, t)
          : [from.x + (edge.to.x - from.x) * t, from.y + (edge.to.y - from.y) * t],
      )
    }
    from = edge.to
  }
  const front = 1 - clamp01(turn / art.quarter)
  const band = art.bands.match
  const even = raw.map((point) => {
    if (front === 0) return point
    let width = 0
    let count = 0
    for (const other of raw) {
      const gap = other[1] - point[1]
      if (gap > band || -gap > band) continue
      width += other[0] < 0 ? -other[0] : other[0]
      count += 1
    }
    const mean = width / count
    const abs = point[0] < 0 ? -point[0] : point[0]
    if (abs < band) return point
    const sign = point[0] < 0 ? -1 : 1
    const x = sign * (abs + (mean - abs) * front)
    const y = point[1]
    return [x, y]
  })
  return loop(even.map((point) => move(point[0], point[1])))
}

export function faceSpacing(near: number, far: number, spacing: number): readonly [number, number] {
  if (spacing === 1) return [near, far]
  const mid = (near + far) / 2
  const half = ((far - near) / 2) * spacing
  return [mid - half, mid + half]
}

const { pens } = art
export const hollowCheek = [
  line("Hollow", "M-.2 .18Q-.15 .26 -.11 .34", pens.contour),
  line("Hollow", "M.2 .18Q.15 .26 .11 .34", pens.contour),
]
export const noseMark: Record<Exclude<NoseMark, "plain">, readonly Stroke[]> = {
  dot: [fill("Nose", "M0 .205C.02 .205 .02 .245 0 .245C-.02 .245 -.02 .205 0 .205Z")],
  line: [line("Nose", "M.003 .175L.006 .23", pens.detail)],
  bridge: [line("Nose", "M.002 .145L.008 .23", pens.detail)],
}
