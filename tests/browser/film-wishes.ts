import type { OpenFilm } from "../../packages/film/src/index.ts"

export async function wishesOf(opened: OpenFilm) {
  const [quick, better] = [
    { short: 90, passes: 4 },
    { short: 90, passes: 6 },
  ]
  const early = await opened.flashes(quick)
  const told: unknown[] = []
  await opened.export({ ...quick, onFlashes: (found) => told.push(...found) })
  const { seen, found } = await opened.flashes(quick)
  const other = await opened.flashes(better)
  const seconds = [await opened.estimate(quick), await opened.estimate(better)]
  const refused = await Promise.allSettled([opened.export({ passes: Number.NaN }), opened.export({ short: 0 })])
  const left = [better, better].map(async (look) => {
    const stop = new AbortController()
    const ending = opened.export({ ...look, signal: stop.signal })
    stop.abort()
    return ending
  })
  const again = await Promise.allSettled([...left, opened.export(quick)])
  return {
    again: again.map(({ status }) => status),
    early: early.seen,
    seen,
    found,
    told,
    other: other.seen,
    seconds,
    refused: refused.map(({ status }) => status),
  }
}
