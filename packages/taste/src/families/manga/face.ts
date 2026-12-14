import art from "./face.json" with { type: "json" }
import { fill, line } from "./head-art.js"
import type { Stroke } from "./ink.js"

export const faceNames = ["plain", "soft", "sharp", "bold", "long", "young", "lean", "broad", "fine"] as const
export type FaceName = (typeof faceNames)[number]
export const castFaces = faceNames.filter((name) => name !== "plain")

type NoseMark = "plain" | "dot" | "line" | "bridge"
export type BrowShape = {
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
  const { taperFrom, taperOver, cheekAt, cheekSpread, jawAt, jawSpread, fullTurn, profileFade, chinFrom } = art.bands
  const t = smooth((y - taperFrom) / taperOver)
  const tip = t * t
  const cheekBand = Math.exp(-((y - cheekAt) ** 2) / cheekSpread)
  const jawBand = Math.exp(-((y - jawAt) ** 2) / jawSpread)
  const profile = clamp01(turn / fullTurn)
  const width = 1 - profile * profileFade
  const scale = 1 + width * (face.cheek * cheekBand + face.jaw * jawBand) - face.taper * tip
  const mid = chinX * smooth((y + 1 / 2) / 1)
  return [mid + (x - mid) * scale, y + face.chin * Math.max(0, y - chinFrom)]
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
