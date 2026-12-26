import { around, cornersIn } from "./geometry.js"
import { between, type Mover, usual } from "./motion.js"
import type { CameraKey, FlatShot, Sight } from "./shot.js"
import { foundAt, pathTo } from "./stood.js"

const usualFill = 0.6
const calmed = { beats: 0.3, samples: 8 }

type Sighter = (id: string | null, beat: number) => Sight

export function sighterOf(
  { camera, size, depth, layers, ground }: Pick<FlatShot, "camera" | "size" | "depth" | "layers" | "ground">,
  mover: Mover,
): Sighter {
  const { w, h } = size
  const middle = { x: w / 2, y: h / 2 }
  const paths = new Map(
    camera
      .flatMap((key) => ("see" in key ? key.see : []))
      .flatMap((id) => {
        const path = pathTo(layers, id)
        return path === null ? [] : [[id, path] as const]
      }),
  )
  const nearer = (id: string) => Math.max(0.05, 1 + (depth?.[id] ?? 0))
  const inside = (at: number, wide: number, whole: number) =>
    wide >= whole ? whole / 2 : Math.min(whole - wide / 2, Math.max(wide / 2, at))

  function seeing(ids: readonly string[], fill: number, beat: number): Sight {
    const spots = ids.flatMap((id) => {
      const path = paths.get(id)
      if (path === undefined) return []
      const { node, matrix, top } = foundAt(path, mover, beat)
      const near = nearer(top)
      return cornersIn(matrix, { x: 0, y: 0, w: node.box.w, h: node.box.h }).map(({ x, y }) => ({
        x: middle.x + (x - middle.x) / near,
        y: middle.y + (y - middle.y) / near,
        near,
      }))
    })
    if (spots.length === 0) return { ...middle, w, rotate: 0 }
    const box = around(spots)
    const { near } = spots[0]!
    const share = Math.max((box.w * near) / w, (box.h * near) / h, 0.002) / fill
    const wide = w * share ** (1 / near)
    const at = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
    const kept = ground?.kind === "image" ? { x: inside(at.x, wide, w), y: inside(at.y, (wide * h) / w, h) } : at
    return { ...kept, w: wide, rotate: 0 }
  }

  function followed(ids: readonly string[], fill: number, beat: number): Sight {
    const all = Array.from({ length: calmed.samples }, (_, at) =>
      seeing(ids, fill, beat + calmed.beats * ((2 * at + 1) / calmed.samples - 1)),
    )
    const mean = (of: (sight: Sight) => number) => all.reduce((sum, each) => sum + of(each), 0) / all.length
    return { x: mean(({ x }) => x), y: mean(({ y }) => y), w: Math.exp(mean((each) => Math.log(each.w))), rotate: 0 }
  }

  const held = new Map<CameraKey, Sight>()
  function sightFor(key: CameraKey, beat: number): Sight {
    const rotate = key.rotate ?? 0
    if (!("see" in key)) return { x: key.x, y: key.y, w: key.w, rotate }
    const fill = key.fill ?? usualFill
    if (key.follow === true) return { ...followed(key.see, fill, beat), rotate }
    const sight = held.get(key) ?? { ...seeing(key.see, fill, key.at), rotate }
    held.set(key, sight)
    return sight
  }

  const line = camera.map((key) => ({ at: key.at, value: key, feel: key.ease ?? usual }))
  function sightAt(beat: number): Sight {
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
