import art from "./face.json" with { type: "json" }
import { fill, line } from "./head-art.js"
import type { Stroke } from "./ink.js"

export const faceNames = ["plain", "soft", "sharp", "bold", "long", "young", "lean", "broad", "fine"] as const
export type FaceName = (typeof faceNames)[number]
export const castFaces = faceNames.filter((name) => name !== "plain")

type NoseMark = "plain" | "dot" | "line" | "bridge"
export type BrowShape = {
  readonly weight: number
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
}

const brow = (weight: number, angle: number, drop: number, span: number, outline?: string): BrowShape => ({
  weight,
  angle,
  drop,
  span,
  ...(outline === undefined ? {} : { outline }),
})
const even = brow(1, 0, 0, 1)
const thin = "M-.5 .055Q-.26 -.07 .04 -.015L.38 .02Q.44 .04 .34 .058Q0 .02 -.2 .012Q-.34 .02 -.5 .055Z"
const straight = "M-.58 .02L.42 .012Q.5 .04 .4 .072L-.54 .078Z"
const heavy = "M-.66 -.01L.5 -.02L.54 .15L-.64 .16Z"

export const faces: Readonly<Record<FaceName, Face>> = {
  plain: { jaw: 0, taper: 0, chin: 0, cheek: 0, feature: 0, brow: even, nose: "plain", mouth: 1, spacing: 1, eye: 1 },
  soft: {
    jaw: 0.32,
    taper: 0,
    chin: -0.3,
    cheek: 0.42,
    feature: 0.02,
    brow: brow(0.5, -12, -0.14, 0.92),
    nose: "dot",
    mouth: 0.92,
    spacing: 1.06,
    eye: 1.12,
  },
  sharp: {
    jaw: -0.22,
    taper: 0.72,
    chin: 0.52,
    cheek: 0,
    feature: -0.02,
    brow: brow(1.2, 20, 0.12, 1.04, straight),
    nose: "line",
    mouth: 0.6,
    spacing: 0.76,
    eye: 0.84,
  },
  bold: {
    jaw: 0.8,
    taper: 0,
    chin: -0.12,
    cheek: 0.08,
    feature: 0,
    brow: brow(1.35, 8, 0.22, 1.16, heavy),
    nose: "bridge",
    mouth: 1.4,
    spacing: 0.88,
    eye: 0.82,
  },
  long: {
    jaw: -0.06,
    taper: 0.04,
    chin: 0.78,
    cheek: -0.06,
    feature: -0.09,
    brow: brow(0.62, 0, 0.02, 0.9, straight),
    nose: "line",
    mouth: 0.82,
    spacing: 0.82,
    eye: 0.7,
  },
  young: {
    jaw: 0.18,
    taper: 0,
    chin: -0.44,
    cheek: 0.36,
    feature: 0.06,
    brow: brow(0.42, -14, -0.16, 0.78),
    nose: "dot",
    mouth: 0.46,
    spacing: 1.24,
    eye: 1.42,
  },
  lean: {
    jaw: -0.28,
    taper: 0.12,
    chin: 0.26,
    cheek: -0.46,
    feature: -0.02,
    brow: brow(0.5, 16, -0.04, 0.84, thin),
    nose: "line",
    mouth: 0.52,
    spacing: 0.64,
    eye: 0.76,
  },
  broad: {
    jaw: 0.95,
    taper: 0,
    chin: -0.18,
    cheek: 0.55,
    feature: 0.02,
    brow: brow(1.3, 2, 0.16, 1.36, heavy),
    nose: "bridge",
    mouth: 1.55,
    spacing: 1.16,
    eye: 0.88,
  },
  fine: {
    jaw: -0.16,
    taper: 0.18,
    chin: -0.02,
    cheek: -0.3,
    feature: 0.01,
    brow: brow(0.48, -10, -0.12, 0.68, thin),
    nose: "dot",
    mouth: 0.5,
    spacing: 0.68,
    eye: 0.68,
  },
}

export const faceOf = (name?: FaceName): Face => faces[name ?? "plain"]

const clamp01 = (n: number) => Math.max(0, Math.min(1, n))
const smooth = (t: number) => {
  const x = clamp01(t)
  return x * x * (3 - 2 * x)
}

export function facePoint(x: number, y: number, face: Face, chinX: number, turn: number): readonly [number, number] {
  const t = smooth((y - 0.28) / 0.26)
  const tip = t * t
  const cheekBand = Math.exp(-((y - 0.18) ** 2) / 0.01)
  const jawBand = Math.exp(-((y - 0.4) ** 2) / 0.018)
  const profile = clamp01(turn / 90)
  const width = 1 - profile * 0.82
  const scale = 1 + width * (face.cheek * cheekBand + face.jaw * jawBand) - face.taper * tip
  const mid = chinX * smooth((y + 0.5) / 1)
  return [mid + (x - mid) * scale, y + face.chin * Math.max(0, y - 0.18)]
}

export function faceSpacing(near: number, far: number, spacing: number): readonly [number, number] {
  if (spacing === 1) return [near, far]
  const mid = (near + far) / 2
  const half = ((far - near) / 2) * spacing
  return [mid - half, mid + half]
}

const { pens } = art
export const noseMark: Record<Exclude<NoseMark, "plain">, readonly Stroke[]> = {
  dot: [fill("Nose", "M0 .205C.02 .205 .02 .245 0 .245C-.02 .245 -.02 .205 0 .205Z")],
  line: [line("Nose", "M.003 .175L.006 .23", pens.detail)],
  bridge: [line("Nose", "M.002 .145L.008 .23", pens.detail)],
}
