import { BlockPropertyError, counts } from "../../tree/index.js"
import anton from "./glyphs/anton.json" with { type: "json" }
import bangers from "./glyphs/bangers.json" with { type: "json" }
import dela from "./glyphs/dela.json" with { type: "json" }
import sedgwick from "./glyphs/sedgwick.json" with { type: "json" }
import {
  type Affine,
  type Contour,
  boundsOf,
  contoursOf,
  joined,
  moved,
  pathOf,
  placed,
  rotated,
  scaled,
  sheared,
} from "./outline.js"

type Baked = {
  readonly cap: number
  readonly space: number
  readonly letters: string
  readonly advances: readonly number[]
  readonly paths: readonly string[]
}

export const soundFaces = ["Dela Gothic One", "Bangers", "Anton", "Sedgwick Ave Display"] as const
export type SoundFace = (typeof soundFaces)[number]
export const soundFills = ["ink", "paper", "tone", "shade", "scene"] as const
export const soundStyles = ["loud", "small"] as const
export type SoundFill = (typeof soundFills)[number]

const baked: Readonly<Record<SoundFace, Baked>> = {
  "Dela Gothic One": dela,
  Bangers: bangers,
  Anton: anton,
  "Sedgwick Ave Display": sedgwick,
}

export const soundCaps = counts({
  letters: 24,
  arc: 120,
  slant: 30,
  grow: 3,
  fade: 0.33,
  rim: 0.3,
  edge: 0.1,
})

const facts = counts({
  step: 1150,
  tight: 40,
  halfTurn: 180,
  seed: 2166136261,
  prime: 16777619,
  stride: 0x6d2b79f5,
  first: 15,
  second: 7,
  third: 61,
  fourth: 14,
  range: 4294967296,
})

export type SoundLook = {
  readonly room: number
  readonly line: number
  readonly turn: number
  readonly lift: number
  readonly swell: number
  readonly outline: number
}

export type SoundSpec = {
  readonly text: string
  readonly style: (typeof soundStyles)[number]
  readonly face: SoundFace
  readonly fill: SoundFill
  readonly direction: "across" | "down"
  readonly arc: number
  readonly slant: number
  readonly grow: number
  readonly jitter: number
  readonly rim: number
  readonly edge: number
}

export type SoundPath = {
  readonly name: string
  readonly d: string
  readonly fill?: SoundFill
  readonly stroke?: "ink" | "paper"
  readonly width?: number
}

export type Sound = {
  readonly paths: readonly SoundPath[]
  readonly bounds: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
}

const readable = (text: string) => [...text.normalize("NFC").toLocaleUpperCase("vi")]

function shuffle(text: string) {
  let seed: number = facts.seed
  for (const unit of text) seed = Math.imul(seed ^ unit.codePointAt(0)!, facts.prime)
  return () => {
    seed = (seed + facts.stride) | 0
    let t = Math.imul(seed ^ (seed >>> facts.first), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> facts.second), facts.third | t)) ^ t
    return (((t ^ (t >>> facts.fourth)) >>> 0) / facts.range) * 2 - 1
  }
}

function glyphsOf(text: string, face: SoundFace) {
  const letters = readable(text)
  if (letters.join("").trim() === "")
    throw new BlockPropertyError("text", "sound-effect: give text, such as BOOM, RẦM! or ドン")
  if (letters.length > soundCaps.letters)
    throw new BlockPropertyError(
      "text",
      `sound-effect: a sound effect holds ${String(soundCaps.letters)} letters; split a longer one into two sound effects`,
    )
  const missing = [...new Set(letters.filter((letter) => letter.trim() !== "" && !glyphOf(letter, face)))]
  if (missing.length > 0)
    throw new BlockPropertyError(
      "text",
      `sound-effect: no face draws ${missing.join(" ")}; use Latin or Vietnamese letters, digits, kana and ! ? . , ~ - ' " … ♥ ♪`,
    )
  return letters.map((letter) =>
    letter.trim() === ""
      ? { letter, advance: baked[face].space, contours: [] as readonly Contour[] }
      : { letter, ...glyphOf(letter, face)! },
  )
}

function glyphOf(letter: string, face: SoundFace) {
  const from = [baked[face], baked["Dela Gothic One"]].find(({ letters }) => letters.includes(letter))
  if (from === undefined) return undefined
  const at = [...from.letters].indexOf(letter)
  return { advance: from.advances[at]!, contours: contoursOf(from.paths[at]!) }
}

export function letterSound(spec: SoundSpec, look: SoundLook): Sound {
  const glyphs = glyphsOf(spec.text, spec.face)
  const across = spec.direction === "across"
  const last = Math.max(1, glyphs.length - 1)
  const sizes = glyphs.map((_, at) => spec.grow ** (at / last))
  const { cap } = baked[spec.face]
  const small = spec.style === "small"
  const [fill, rim, edge] = small ? (["paper", 0, look.outline] as const) : [spec.fill, spec.rim, spec.edge]
  const room = rim * cap * look.room
  const steps = glyphs.map(
    ({ advance }, at) => (across ? advance - facts.tight + room : Math.max(advance, facts.step) + room) * sizes[at]!,
  )
  const length = steps.reduce((sum, step) => sum + step, 0)
  const bend = (spec.arc * Math.PI) / facts.halfTurn
  const random = shuffle(glyphs.map(({ letter }) => letter).join(""))
  const paths: SoundPath[] = []
  const seen = new Map<string, number>()
  let along = 0
  for (const [at, { letter, advance, contours }] of glyphs.entries()) {
    const scale = sizes[at]!
    const middle = along + steps[at]! / 2 - length / 2
    along += steps[at]!
    const wobble = [random(), random(), random()] as const
    if (contours.length === 0) continue
    const sweep = bend === 0 ? 0 : (middle / length) * bend
    const radius = bend === 0 ? 0 : length / bend
    const [side, drop] = bend === 0 ? [middle, 0] : [radius * Math.sin(sweep), radius * (1 - Math.cos(sweep))]
    const centre = across ? moved(side, drop) : moved(-drop, side)
    const tilt = ((sweep * facts.halfTurn) / Math.PI) * (across ? 1 : -1) + spec.jitter * look.turn * wobble[0]
    const lift = spec.jitter * look.lift * cap * scale * wobble[1]
    const grown = scale * (1 + spec.jitter * look.swell * wobble[2])
    const by: Affine = [
      moved(0, lift),
      rotated(tilt),
      scaled(grown),
      sheared(spec.slant),
      moved(-advance / 2, cap / 2),
    ].reduceRight((inner, outer) => joined(outer, inner))
    const d = pathOf(placed(contours, joined(centre, by)))
    const count = (seen.get(letter) ?? 0) + 1
    seen.set(letter, count)
    const name = count === 1 ? letter : `${letter} ${String(count)}`
    const unit = cap * grown
    if (edge > 0) paths.push({ name: `${name} edge`, d, stroke: "ink", width: 2 * (rim + edge) * unit })
    if (rim > 0) paths.push({ name: `${name} rim`, d, stroke: "paper", width: 2 * rim * unit })
    paths.push({
      name,
      d,
      fill,
      ...(small || fill === "ink" || fill === "scene" ? {} : { stroke: "ink" as const, width: 2 * look.line * unit }),
    })
  }
  return { paths, bounds: reach(paths) }
}

function reach(paths: readonly SoundPath[]) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const { d, width = 0 } of paths) {
    const box = boundsOf(contoursOf(d))
    ;[x0, y0] = [Math.min(x0, box.x0 - width / 2), Math.min(y0, box.y0 - width / 2)]
    ;[x1, y1] = [Math.max(x1, box.x1 + width / 2), Math.max(y1, box.y1 + width / 2)]
  }
  return { x0, y0, x1, y1 }
}
