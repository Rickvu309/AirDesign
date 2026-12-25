import { cutsOf, type Film, type Material, type Shot } from "../film.js"

const engineVersion = 2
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

const hex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes).slice(0, 16)].map((byte) => byte.toString(16).padStart(2, "0")).join("")

export const nameOf = async (bytes: BufferSource): Promise<string> => hex(await crypto.subtle.digest("SHA-256", bytes))

const keyOf = async (parts: unknown): Promise<string> => nameOf(new TextEncoder().encode(JSON.stringify(parts)))

const looksOf = ({ cut, depth, face, thick, core, colors }: Material) => [cut, depth, face, thick, core, colors]

export async function piecesOf(film: Film, quality: Quality): Promise<Piece[]> {
  const { bpm, fps, material } = film
  const step = pieceSeconds * fps
  const { width, height, passes, codec, bitsPerPixel, letters } = quality
  const same = [engineVersion, bpm, fps, width, height, passes, codec, bitsPerPixel, letters]
  const all = cutsOf(film).map(async ({ shot, at, frames, drawn }) => {
    const { id: _, ...drawing } = shot
    const used = shot.actors.map(({ cast }) => material.find(({ id }) => id === cast)).map((is) => is && looksOf(is))
    return Promise.all(
      Array.from({ length: Math.ceil(frames / step) }, async (_, index) => {
        const from = index * step
        const last = from + step >= frames
        const end = last ? drawn : from + step
        return {
          key: await keyOf([same, drawing, used, from, end]),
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
