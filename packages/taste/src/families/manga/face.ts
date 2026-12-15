import { pathSegments } from "@airdesign/doom"
import art from "./face.json" with { type: "json" }
import { mangaFacts as facts } from "./facts.js"
import { line } from "./head-art.js"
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
  readonly lash: number
  readonly lip: number
}

const arches = {
  thin: "M-.56 .01Q-.3 -.1 .04 -.03L.4 .0Q.5 .07 .34 .12Q.02 .07 -.18 .06Q-.38 .04 -.56 .01Z",
  straight: "M-.64 -.05L.48 -.06L.5 .11L-.62 .12Z",
  heavy: "M-.68 -.08L.52 -.09L.56 .16L-.66 .18Z",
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
    lash: row.lash,
    lip: row.lip,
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
    if (point[1] > art.bands.noseLow && point[1] < art.bands.noseHigh) return point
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
  const round = (n: number) => Math.round(n * facts.thousandths) / facts.thousandths
  let moved = even.map((point) => move(point[0], point[1]))
  for (let pass = 0; pass < art.bands.easePasses; pass++) {
    let hot = false
    moved = moved.map((point, i) => {
      const prev = moved.at(i - 1)!
      const next = moved[(i + 1) % moved.length]!
      const ux = point[0] - prev[0]
      const uy = point[1] - prev[1]
      const vx = next[0] - point[0]
      const vy = next[1] - point[1]
      const bend = Math.abs((Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) * facts.halfTurn) / Math.PI)
      if (bend < art.bands.easeBend || point[1] < art.bands.easeFrom || point[1] > art.bands.easeTo) return point
      hot = true
      const pull = art.bands.easePull
      const midX = (prev[0] + next[0]) / 2
      const midY = (prev[1] + next[1]) / 2
      return [point[0] * (1 - pull) + midX * pull, point[1] * (1 - pull) + midY * pull] as Flat
    })
    if (!hot) break
  }
  const kept: Flat[] = []
  for (const point of moved) {
    const prev = kept.at(-1)
    if (prev !== undefined && Math.hypot(point[0] - prev[0], point[1] - prev[1]) < art.bands.easeJoin) continue
    kept.push(point)
  }
  const first = kept[0]
  const last = kept.at(-1)
  if (
    first !== undefined &&
    last !== undefined &&
    kept.length > art.bands.easeKeep &&
    Math.hypot(first[0] - last[0], first[1] - last[1]) < art.bands.easeJoin
  )
    kept.pop()
  return `M${kept.map(([x, y]) => `${String(round(x))} ${String(round(y))}`).join("L")}Z`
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
