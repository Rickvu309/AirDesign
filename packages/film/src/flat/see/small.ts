import { piecesOf, type Shown, type Still } from "./shown.js"

export type Small = Still & { readonly layer: string; readonly size: number; readonly needs: number }

const phone = { rests: 1, wide: 0.026, opaque: 0.9, inside: 0.5, faint: 0.3 } as const

const isRead = ({ size, opacity, bare, isGhost }: Shown) =>
  !isGhost && (size >= phone.wide ? opacity >= phone.faint && bare > 0 : opacity >= phone.opaque && bare > phone.inside)

export function smallIn(
  shownAt: (beat: number) => readonly Shown[],
  stills: readonly Still[],
  { turns, wide, bpm }: { readonly turns: readonly number[]; readonly wide: number; readonly bpm: number },
): Small | undefined {
  const found: Small[] = []
  for (const { start, end } of stills.flatMap((still) => piecesOf(still, turns))) {
    const [largest] = shownAt((start + end) / 2)
      .filter(isRead)
      .toSorted((one, other) => other.size - one.size)
    if (largest === undefined || largest.size >= phone.wide) continue
    const { layer, size } = largest
    const last = found.at(-1)
    if (last?.end === start && last.layer === layer) found[found.length - 1] = { ...last, end }
    else found.push({ start, end, layer, size: size * wide, needs: phone.wide * wide })
  }
  return found
    .filter(({ start, end }) => ((end - start) * 60) / bpm >= phone.rests)
    .toSorted((one, other) => other.end - other.start - (one.end - one.start))[0]
}
