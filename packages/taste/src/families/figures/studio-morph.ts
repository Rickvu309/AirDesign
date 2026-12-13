import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { isRecord } from "./scene-read.js"
import { readStudio, type Studio, type Surface } from "./studio-scene.js"

type Raw = Readonly<Record<string, unknown>>
type Entry = { readonly on: string; readonly offset?: Point; readonly turn?: Point; readonly about?: Point }

const turnAround = 2 * figureFacts.halfTurn
const origin: Point = [0, 0, 0]
const between = (a: number, b: number, t: number) => a + (b - a) * t
const wrapped = (degrees: number) => {
  const turned = (((degrees % turnAround) + turnAround + figureFacts.halfTurn) % turnAround) - figureFacts.halfTurn
  return turned === -figureFacts.halfTurn ? figureFacts.halfTurn : turned
}
const mixed = (a: Point, b: Point, t: number): Point => [
  between(a[0], b[0], t),
  between(a[1], b[1], t),
  between(a[2], b[2], t),
]

function cameraBetween(from: unknown, to: unknown, t: number) {
  if (!isRecord(from) || !isRecord(to)) return to
  const [a, b] = [Number(from.azimuth), Number(to.azimuth)]
  const turn = wrapped(b - a)
  return {
    azimuth: t === 1 ? b : t === 0 ? a : wrapped(a + turn * t),
    elevation: between(Number(from.elevation), Number(to.elevation), t),
  }
}

const entries = (pose: unknown): readonly Entry[] =>
  isRecord(pose) && Array.isArray(pose.parts) ? (pose.parts as readonly Entry[]) : []

function poseBetween(from: unknown, to: unknown, t: number) {
  const [start, end] = [entries(from), entries(to)]
  const names = [...new Set([...start, ...end].map(({ on }) => on))]
  const parts = names.map((on) => {
    const [a, b] = [start.find((each) => each.on === on), end.find((each) => each.on === on)]
    const about = a?.about && b?.about ? mixed(a.about, b.about, t) : (b?.about ?? a?.about)
    return {
      on,
      offset: mixed(a?.offset ?? origin, b?.offset ?? origin, t),
      turn: mixed(a?.turn ?? origin, b?.turn ?? origin, t),
      ...(about === undefined ? {} : { about }),
    }
  })
  const apartOf = (pose: unknown) => (isRecord(pose) && typeof pose.apart === "number" ? pose.apart : 0)
  return { apart: between(apartOf(from), apartOf(to), t), ...(parts.length === 0 ? {} : { parts }) }
}

const surfaceBetween = (a: Surface, b: Surface, t: number): Surface => {
  const { grain, pattern } = t < figureFacts.half ? a : b
  return {
    color: mixed(a.color, b.color, t),
    metalness: between(a.metalness, b.metalness, t),
    roughness: between(a.roughness, b.roughness, t),
    coat: between(a.coat, b.coat, t),
    transmission: between(a.transmission, b.transmission, t),
    emission: between(a.emission, b.emission, t),
    ...(grain === undefined ? {} : { grain }),
    ...(pattern === undefined ? {} : { pattern }),
  }
}

let held: { readonly key: string; readonly surfaces: readonly Surface[] } | undefined

function surfacesOf(raw: Raw) {
  const key = JSON.stringify(raw)
  if (held?.key !== key) held = { key, surfaces: readStudio(raw).surfaces }
  return held.surfaces
}

export function studioBetween(from: Raw, to: Raw, t: number): Studio {
  if (t >= 1) return readStudio(to)
  if (t <= 0) return readStudio(from)
  const scene = readStudio({
    ...to,
    camera: cameraBetween(from.camera, to.camera, t),
    pose: poseBetween(from.pose, to.pose, t),
  })
  if ((from.highlight ?? "") === (to.highlight ?? "")) return scene
  const start = surfacesOf(from)
  return { ...scene, surfaces: scene.surfaces.map((end, at) => surfaceBetween(start[at] ?? end, end, t)) }
}
