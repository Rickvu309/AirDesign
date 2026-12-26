import type { OpenFilm } from "../../packages/film/src/index.ts"

export async function wishesOf(opened: OpenFilm) {
  const [quick, better] = [
    { short: 90, passes: 4 },
    { short: 90, passes: 6 },
  ]
  const early = await opened.flashes(quick)
  await opened.export(quick)
  const { seen, found } = await opened.flashes(quick)
  const other = await opened.flashes(better)
  const seconds = [await opened.estimate(quick), await opened.estimate(better)]
  const refused = await Promise.allSettled([opened.export({ passes: Number.NaN }), opened.export({ short: 0 })])
  return { early: early.seen, seen, found, other: other.seen, seconds, refused: refused.map(({ status }) => status) }
}
