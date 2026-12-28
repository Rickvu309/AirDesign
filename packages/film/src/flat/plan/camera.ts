import type { Move, Timing } from "@airdesign/doom"
import { bandIn } from "../band.js"
import type { Mover } from "../motion.js"
import type { CameraKey, FlatShot, Sight } from "../shot.js"
import { sighterOf } from "../sight.js"
import { type pathsIn, placeOf, whereIn } from "./stand.js"
import { easeOf } from "./tracks.js"
import { type Fault, type Moves, type Spans, startsBy } from "./when.js"

const usualFill = 0.7
const nearly = 1e-6
const faint = 0.1

type Said = NonNullable<Timing["camera"]>[number]
export type Look = Said & { readonly start: number; readonly end: number; readonly opens: boolean }
type Standing = {
  readonly paths: ReturnType<typeof pathsIn>
  readonly motion: Moves
  readonly spans: Spans
  readonly mover: Mover
}

export const appears = ({ from }: Move) =>
  from !== undefined &&
  (from.as !== undefined ||
    [from.opacity, from.scale, from.scaleX, from.scaleY, from.reveal, from.typed].some(
      (value) => (value ?? 1) <= faint,
    ))

function arrivedBy(id: string, away: boolean, { paths, motion, spans }: Standing): number {
  const ends = paths.get(id)!.flatMap((node) => {
    const first =
      motion[node.id]?.moves
        .filter((move) => appears(move) || (away && move.from !== undefined))
        .map((move) => spans.get(node.id)!.get(move.id)!) ?? []
    return first.length === 0 ? [] : [first.reduce((one, other) => (other.start < one.start ? other : one)).end]
  })
  return Math.max(0, ...ends)
}

export function looksOf({ beats, camera = [] }: Timing, spans: Spans, faults: Fault[]): readonly Look[] {
  return camera.map((look) => {
    const mark = look.with ?? look.after ?? look.before
    const own = mark === undefined ? [] : [...(spans.get(mark.layer) ?? [])]
    const each = own.flatMap(([id, span]) => (mark!.move === undefined || mark!.move === id ? [span] : []))
    if (mark !== undefined && each.length === 0) faults.push({ why: "still-layer", layer: "", names: mark.layer })
    const long = look.feel === "cut" ? 0 : (look.for ?? 1)
    const wanted = each.length === 0 ? look.at : startsBy(look, each, long) + (look.plus ?? 0)
    const start = Math.max(0, wanted)
    if (start >= beats) faults.push({ why: "late", layer: "" })
    const opens = mark === undefined && start === 0
    const end = opens ? 0 : look.before === undefined ? start + long : Math.max(start, wanted + long)
    return { ...look, start, end, opens }
  })
}

export function cameraOf(
  shot: Pick<FlatShot, "id" | "size" | "layers" | "beats" | "ground" | "depth" | "band">,
  looks: readonly Look[],
  standing: Standing,
  faults: Fault[],
): readonly CameraKey[] {
  const { w: wide } = shot.size
  const frame = bandIn(shot)
  const [right, bottom] = [frame.x + frame.w, frame.y + frame.h]
  const sightIn = (keys: readonly CameraKey[], beat: number): Sight =>
    sighterOf({ ...shot, camera: keys }, standing.mover)(null, beat)
  const within = (middle: number, half: number, from: number, to: number) =>
    Math.min(to - half, Math.max(from + half, middle))

  function closeTo(see: readonly string[], fill: number, beat: number): Sight {
    const comes = see.map((id) => {
      const { x, y, w: across, h } = placeOf(whereIn(standing.paths, standing.mover)(id, beat)!)
      return arrivedBy(id, x + across <= frame.x || y + h <= frame.y || x >= right || y >= bottom, standing)
    })
    const at = Math.max(beat, ...comes)
    const seen = sightIn([{ at, see, fill }], at)
    const w = Math.min(wide, seen.w)
    const near = w / wide / 2
    const x = within(seen.x, near * frame.w, frame.x, right)
    return { ...seen, x, y: within(seen.y, near * frame.h, frame.y, bottom), w }
  }

  let keys: CameraKey[] = []
  for (const look of looks.toSorted((one, other) => one.start - other.start)) {
    const named = look.see === undefined ? [] : [look.see, ...(look.also ?? [])]
    const see = named.filter((id) => standing.paths.has(id))
    for (const id of named) if (!standing.paths.has(id)) faults.push({ why: "gone-layer", layer: "", names: id })
    if (see.length === 0 && named.length > 0) continue
    const { start, end } = look
    const now = sightIn(keys, start)
    const fill = look.fill ?? usualFill
    const { x, y, w } = see.length === 0 ? now : closeTo(see, fill, end)
    const next = {
      x: look.x ?? x,
      y: look.y ?? y,
      w: Math.max(1, look.w === undefined ? w : (look.w * wide) / frame.w),
      rotate: look.rotate ?? now.rotate,
    }
    const cut = keys.some(({ at }) => at > start + nearly)
    if (cut) faults.push({ why: "clash", layer: "" })
    keys = keys.filter(({ at }) => at <= start + nearly)
    const starts = Math.max(start, keys.at(-1)?.at ?? 0)
    if (end > start) keys.push({ at: starts, ...now, ease: cut ? "even" : "cut" })
    const lands = { at: Math.max(starts, end), ease: end > start ? easeOf(look.feel) : "cut" } as const
    keys.push(
      look.follow === true && see.length > 0
        ? { ...lands, see, fill, follow: true, within: shot.id, rotate: next.rotate }
        : { ...lands, ...next },
    )
  }
  return keys
}
