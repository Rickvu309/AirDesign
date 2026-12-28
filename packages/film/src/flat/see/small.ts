import { textOf } from "../plan/plan.js"
import type { Places } from "./places.js"
import type { Staged } from "./staged.js"
import { hiding } from "./words.js"

type Still = { readonly start: number; readonly end: number }
export type Small = Still & { readonly layer: string; readonly size: number; readonly needs: number }

const phone = { rests: 1, wide: 0.026, opaque: 0.9, inside: 0.5 } as const

export function smallIn(
  staged: Staged,
  places: Places,
  own: Places,
  stills: readonly Still[],
  bpm: number,
): Small | undefined {
  const { paths, placeAt, tall } = places
  const words = [...paths].filter(([id, path]) => own.paths.has(id) && textOf(path.at(-1)!).trim() !== "")
  const hidden = new Map(words.map(([id, path]) => [id, hiding(staged, path)]))
  const { w } = staged.plan.shot.size
  const found = stills.flatMap((still): Small[] => {
    const { start, end } = still
    if (((end - start) * 60) / bpm < phone.rests) return []
    const beat = (start + end) / 2
    const sizes = words.flatMap(([layer]) => {
      if (hidden.get(layer)!.some((each) => (each.comes && beat < each.end) || (each.goes && beat > each.start)))
        return []
      const place = placeAt(layer, beat)
      const across = Math.min(1, place.x + place.w) - Math.max(0, place.x)
      const down = Math.min(tall, place.y + place.h) - Math.max(0, place.y)
      const shows = across > phone.inside * place.w && down > phone.inside * place.h
      return shows && place.opacity >= phone.opaque ? [{ layer, size: place.letter * tall }] : []
    })
    const [largest] = sizes.toSorted((one, other) => other.size - one.size)
    if (largest === undefined || largest.size >= phone.wide) return []
    return [{ ...still, layer: largest.layer, size: largest.size * w, needs: phone.wide * w }]
  })
  return found.toSorted((one, other) => other.end - other.start - (one.end - one.start))[0]
}
