import { bandIn } from "./band.js"
import type { Region } from "./brush.js"
import { around, cornersIn } from "./geometry.js"
import { between, usual } from "./line.js"
import type { Mover, Now } from "./motion.js"
import type { CameraKey, FlatShot, Seeing, Sight } from "./shot.js"
import { foundAt, pathTo } from "./stood.js"

const usualFill = 0.6
export const calmed = { beats: 0.3, apart: 0.025 }
const closest = 1 / 40
const shown = 0.1
const remembered = 256

export const nearer = (depth = 0) => Math.max(0.05, 1 + depth)

type Sighter = (id: string | null, beat: number) => Sight

export function sighterOf(
  {
    id: whose,
    camera,
    size,
    depth,
    layers,
    ground,
    beats,
    band,
  }: Pick<FlatShot, "id" | "camera" | "size" | "depth" | "layers" | "ground" | "beats" | "band">,
  { eye, ...own }: Mover,
): Sighter {
  const mover = eye ?? own
  const { w, h } = size
  const middle = { x: w / 2, y: h / 2 }
  const paths = new Map(
    camera
      .flatMap((key) => ("see" in key ? [...key.see, ...(key.within === undefined ? [] : [key.within])] : []))
      .flatMap((id) => {
        const path = pathTo(layers, id)
        return path === null ? [] : [[id, path] as const]
      }),
  )
  const inside = (at: number, wide: number, from: number, whole: number) =>
    wide >= whole ? from + whole / 2 : Math.min(from + whole - wide / 2, Math.max(from + wide / 2, at))

  const ends = new Map<string, Now>()
  function grownUp(id: string, beat: number): Now {
    const now = mover.now(id, beat)
    const end = ends.get(id) ?? mover.now(id, beats)
    ends.set(id, end)
    const least = (of: "scale" | "scaleX" | "scaleY") => Math.max(now[of], end[of] < shown ? 1 : end[of])
    return { ...now, scale: least("scale"), scaleX: least("scaleX"), scaleY: least("scaleY") }
  }
  const settled = { now: grownUp }

  function spotsOf(ids: readonly string[], beat: number) {
    return ids.flatMap((id) => {
      const path = paths.get(id)
      if (path === undefined) return []
      const { node, matrix, top } = foundAt(path, settled, beat)
      const near = nearer(depth?.[top])
      return cornersIn(matrix, { x: 0, y: 0, w: node.box.w, h: node.box.h }).map(({ x, y }) => ({
        x: middle.x + (x - middle.x) / near,
        y: middle.y + (y - middle.y) / near,
        near,
      }))
    })
  }

  const whole: Region = bandIn({ size, ...(band === undefined ? {} : { band }) })
  const [across, down] = [whole.w / w, whole.h / h]

  function seeing({ see, fill = usualFill, within }: Seeing, beat: number): Sight {
    const spots = spotsOf(see, beat)
    if (spots.length === 0) return { ...middle, w, rotate: 0 }
    const box = around(spots)
    const { near } = spots[0]!
    const share = Math.max((box.w * near) / whole.w, (box.h * near) / whole.h) / fill
    const bounds = within === undefined ? [] : spotsOf([within], beat)
    const kept = bounds.length > 0 ? around(bounds) : within === whose || ground?.kind === "image" ? whole : null
    const most =
      kept === null ? Infinity : Math.max(w * closest, Math.min(kept.w, (kept.h * whole.w) / whole.h) / across)
    const wide = Math.min(most, Math.max(closest, share ** (1 / near)) * w)
    const at = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
    const held =
      kept === null
        ? at
        : { x: inside(at.x, wide * across, kept.x, kept.w), y: inside(at.y, ((wide * h) / w) * down, kept.y, kept.h) }
    return { ...held, w: wide, rotate: 0 }
  }

  function followed(key: Seeing, beat: number): Sight {
    const first = Math.ceil((beat - calmed.beats) / calmed.apart)
    const count = Math.floor((beat + calmed.beats) / calmed.apart) - first + 1
    const all = Array.from({ length: count }, (_, at) => {
      const time = (first + at) * calmed.apart
      return { ...seeing(key, time), weight: 1 + Math.cos((Math.PI * (time - beat)) / calmed.beats) }
    })
    const total = all.reduce((sum, { weight }) => sum + weight, 0)
    const mean = (of: (sight: Sight) => number) => all.reduce((sum, each) => sum + of(each) * each.weight, 0) / total
    return { x: mean(({ x }) => x), y: mean(({ y }) => y), w: Math.exp(mean((each) => Math.log(each.w))), rotate: 0 }
  }

  const held = new Map<CameraKey, Sight>()
  function sightFor(key: CameraKey, beat: number): Sight {
    const rotate = key.rotate ?? 0
    if (!("see" in key)) return { x: key.x, y: key.y, w: key.w, rotate }
    if (key.follow === true) return { ...followed(key, beat), rotate }
    const sight = held.get(key) ?? { ...seeing(key, key.at), rotate }
    held.set(key, sight)
    return sight
  }

  const line = camera
    .toSorted((one, other) => one.at - other.at)
    .map((key) => ({ at: key.at, value: key, feel: key.ease ?? usual }))
  const known = new Map<number, Sight>()
  function sightAt(beat: number): Sight {
    const sight = known.get(beat) ?? lookAt(beat)
    if (known.size >= remembered) known.clear()
    known.set(beat, sight)
    return sight
  }

  function lookAt(beat: number): Sight {
    const found = between(line, beat)
    if (found === undefined) return { ...middle, w, rotate: 0 }
    const [from, to] = [sightFor(found.from, beat), sightFor(found.to, beat)]
    const { time } = found
    const wide = from.w * (to.w / from.w) ** time
    const near = Math.abs(to.w / from.w - 1) < 1e-4 ? time : (wide - from.w) / (to.w - from.w)
    return {
      x: from.x + (to.x - from.x) * near,
      y: from.y + (to.y - from.y) * near,
      w: wide,
      rotate: from.rotate + (to.rotate - from.rotate) * time,
    }
  }

  return (id, beat) => {
    const { x, y, w: wide, rotate } = sightAt(beat)
    const near = id === null ? 1 : 1 + (depth?.[id] ?? 0)
    return {
      x: middle.x + (x - middle.x) * near,
      y: middle.y + (y - middle.y) * near,
      w: w * (wide / w) ** near,
      rotate,
    }
  }
}
