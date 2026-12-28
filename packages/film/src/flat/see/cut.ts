import { piecesOf, type Shown, type Still } from "./shown.js"

export type Cut = Still & { readonly layer: string; readonly share: number }

const cutting = { rests: 0.5, large: 0.05, least: 0.04, most: 0.95, opaque: 0.9, alike: 0.85 } as const

export function cutsIn(
  shownAt: (beat: number) => readonly Shown[],
  stills: readonly Still[],
  { turns, bpm }: { readonly turns: readonly number[]; readonly bpm: number },
): Cut | undefined {
  const found: Cut[] = []
  for (const { start, end } of stills.flatMap((still) => piecesOf(still, turns))) {
    const shown = shownAt((start + end) / 2)
    const [largest] = shown
      .filter(({ isGhost, opacity, bare }) => !isGhost && opacity >= cutting.opaque && bare > 0)
      .toSorted((one, other) => other.size - one.size)
    if (largest === undefined || largest.size < cutting.large) continue
    const { layer, said, off } = largest
    if (off < cutting.least || off > cutting.most) continue
    const isOneOfMany = shown.some(
      (other) =>
        other !== largest && other.size >= cutting.alike * largest.size && (other.said === said || other.off === 0),
    )
    if (isOneOfMany) continue
    const last = found.at(-1)
    if (last?.end === start && last.layer === layer) found[found.length - 1] = { ...last, end }
    else found.push({ start, end, layer, share: off })
  }
  return found
    .filter(({ start, end }) => ((end - start) * 60) / bpm >= cutting.rests)
    .toSorted((one, other) => other.end - other.start - (one.end - one.start))[0]
}
