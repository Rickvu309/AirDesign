import { applyMatrix } from "@airdesign/doom"
import { cornersIn } from "../geometry.js"
import { textOf } from "../plan/plan.js"
import { bandsOf, inkOf } from "../worded.js"
import type { Places } from "./places.js"
import { holds, platesIn, solidity } from "./plates.js"
import type { Staged } from "./staged.js"

type Still = { readonly start: number; readonly end: number }
export type Small = Still & { readonly layer: string; readonly size: number; readonly needs: number }

const phone = { rests: 1, wide: 0.026, opaque: 0.9, inside: 0.5, faint: 0.3, points: 20 } as const

const piecesOf = ({ start, end }: Still, turns: readonly number[]): readonly Still[] => {
  const cuts = [start, ...turns.filter((at) => at > start && at < end).toSorted((one, other) => one - other), end]
  return cuts.slice(1).map((until, at) => ({ start: cuts[at]!, end: until }))
}

export function smallIn(
  staged: Staged,
  places: Places,
  own: Places,
  stills: readonly Still[],
  bpm: number,
): Small | undefined {
  const { placeAt, standAt, tall } = places
  const { all, isHidden, clipsOf, layered, platesAt, isGhost } = platesIn(staged, places)
  const words = all.filter(({ id, path }) => own.paths.has(id) && textOf(path.at(-1)!).trim() !== "")
  const { w } = staged.plan.shot.size

  function isRead(layer: (typeof words)[number], size: number, beat: number): boolean {
    const { found, matrix } = standAt(layer.id, beat)
    const isLarge = size >= phone.wide
    if (found.opacity < (isLarge ? phone.faint : phone.opaque)) return false
    const [plates, clips] = [platesAt(beat), clipsOf(layer, beat)]
    const above = plates.filter(({ at, id }) => at > layer.at && !layer.path.some((node) => node.id === id))
    const points = bandsOf(found.node).flatMap((band) =>
      Array.from({ length: phone.points }, (_, at) =>
        applyMatrix(matrix, { x: band.x + ((at + 0.5) / phone.points) * band.w, y: band.y + band.h / 2 }),
      ),
    )
    const bare = points.filter(
      (point) =>
        point.x > 0 &&
        point.x < 1 &&
        point.y > 0 &&
        point.y < tall &&
        clips.every((quad) => holds(quad, point)) &&
        !above.some(({ quads }) => quads.every((quad) => holds(quad, point))),
    )
    if (bare.length <= (isLarge ? 0 : phone.inside * points.length)) return false
    if (solidity(found.node) > phone.inside || (found.now.mark ?? 0) > phone.inside) return true
    const [one, , other] = cornersIn(matrix, { x: 0, y: 0, w: found.node.box.w, h: found.node.box.h })
    return !isGhost(layer.at, inkOf(found), { x: (one!.x + other!.x) / 2, y: (one!.y + other!.y) / 2 }, plates)
  }

  function largestIn({ start, end }: Still): Small | undefined {
    const beat = (start + end) / 2
    const [largest] = layered(words, beat)
      .flatMap((layer) => {
        if (isHidden(layer, beat)) return []
        const size = placeAt(layer.id, beat).letter * tall
        return isRead(layer, size, beat) ? [{ layer: layer.id, size }] : []
      })
      .toSorted((one, other) => other.size - one.size)
    if (largest === undefined || largest.size >= phone.wide) return undefined
    return { start, end, layer: largest.layer, size: largest.size * w, needs: phone.wide * w }
  }

  const found: Small[] = []
  for (const piece of stills.flatMap((still) => piecesOf(still, staged.turns))) {
    const [small, last] = [largestIn(piece), found.at(-1)]
    if (small === undefined) continue
    if (last?.end === small.start && last.layer === small.layer) found[found.length - 1] = { ...last, end: small.end }
    else found.push(small)
  }
  return found
    .filter(({ start, end }) => ((end - start) * 60) / bpm >= phone.rests)
    .toSorted((one, other) => other.end - other.start - (one.end - one.start))[0]
}
