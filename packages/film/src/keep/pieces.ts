import { cutsOf, type Film, sceneOf, type Shot } from "../film.js"
import { keyOf, looksIn } from "./looks.js"

const engineVersion = 8
const pieceSeconds = 2

export type Quality = {
  readonly width: number
  readonly height: number
  readonly passes: number
  readonly codec: string
  readonly bitsPerPixel: number
  readonly letters: string
}
export type Piece = {
  readonly key: string
  readonly shot: Shot
  readonly from: number
  readonly drawn: number
  readonly at: number
  readonly frames: number
}

export async function piecesOf(film: Film, quality: Quality): Promise<Piece[]> {
  const { bpm, fps } = film
  const step = pieceSeconds * fps
  const { width, height, passes, codec, bitsPerPixel, letters } = quality
  const same = [engineVersion, bpm, fps, width, height, passes, codec, bitsPerPixel, letters]
  const looks = looksIn(sceneOf(film))
  const all = cutsOf(film).map(async ({ shot, at, frames, drawn }) => {
    const look = await looks.shot(shot)
    return Promise.all(
      Array.from({ length: Math.ceil(frames / step) }, async (_, index) => {
        const from = index * step
        const last = from + step >= frames
        const end = last ? drawn : from + step
        return {
          key: await keyOf([same, look, from, end]),
          shot,
          from,
          drawn: end - from,
          at: at + from,
          frames: Math.min(step, frames - from),
        }
      }),
    )
  })
  return (await Promise.all(all)).flat()
}

export const pieceAt = (pieces: readonly Piece[], frame: number): Piece | undefined =>
  pieces.find(({ at, frames }) => frame >= at && frame < at + frames)
