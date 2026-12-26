import type { Move, Timing } from "@airdesign/doom"
import type { Mover } from "../motion.js"
import type { CameraKey, FlatShot, Sight } from "../shot.js"
import { sighterOf } from "../sight.js"
import { type pathsIn, placeOf, whereIn } from "./stand.js"
import { easeOf } from "./tracks.js"
import type { Fault, Moves, Spans } from "./when.js"

const usualFill = 0.7
const nearly = 1e-6
const faint = 0.1

type Standing = {
  readonly paths: ReturnType<typeof pathsIn>
  readonly motion: Moves
  readonly spans: Spans
  readonly mover: Mover
}

const appears = ({ from }: Move) =>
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

export function cameraOf(
  shot: Pick<FlatShot, "id" | "size" | "layers" | "beats" | "ground" | "depth">,
  { camera = [] }: Timing,
  standing: Standing,
  faults: Fault[],
): readonly CameraKey[] {
  const { w: wide, h: tall } = shot.size
  const sightIn = (keys: readonly CameraKey[], beat: number): Sight =>
    sighterOf({ ...shot, camera: keys }, standing.mover)(null, beat)
  const within = (middle: number, half: number, whole: number) => Math.min(whole - half, Math.max(half, middle))

  function closeTo(id: string, fill: number, beat: number): Sight {
    const { x, y, w: across, h } = placeOf(whereIn(standing.paths, standing.mover)(id, beat)!)
    const away = x + across <= 0 || y + h <= 0 || x >= wide || y >= tall
    const at = Math.max(beat, arrivedBy(id, away, standing))
    const seen = sightIn([{ at, see: [id], fill }], at)
    const w = Math.min(wide, seen.w)
    return { ...seen, x: within(seen.x, w / 2, wide), y: within(seen.y, (w * tall) / wide / 2, tall), w }
  }

  let keys: CameraKey[] = []
  for (const look of camera.toSorted((one, other) => one.at - other.at)) {
    if (look.see !== undefined && !standing.paths.has(look.see)) {
      faults.push({ why: "gone-layer", layer: "", names: look.see })
      continue
    }
    const end = look.at + (look.at === 0 || look.feel === "cut" ? 0 : (look.for ?? 1))
    const now = sightIn(keys, look.at)
    const { x, y, w } = look.see === undefined ? now : closeTo(look.see, look.fill ?? usualFill, end)
    const next = {
      x: look.x ?? x,
      y: look.y ?? y,
      w: Math.max(1, look.w ?? w),
      rotate: look.rotate ?? now.rotate,
    }
    const cut = keys.some(({ at }) => at > look.at + nearly)
    if (cut) faults.push({ why: "clash", layer: "" })
    keys = keys.filter(({ at }) => at <= look.at + nearly)
    const starts = Math.max(look.at, keys.at(-1)?.at ?? 0)
    if (end > look.at) keys.push({ at: starts, ...now, ease: cut ? "even" : "cut" })
    keys.push({ at: Math.max(starts, end), ...next, ease: end > look.at ? easeOf(look.feel) : "cut" })
  }
  return keys
}
