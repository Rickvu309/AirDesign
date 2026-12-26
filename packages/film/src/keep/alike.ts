import { turns } from "../later.js"
import type { Piece, Quality } from "./pieces.js"
import { pressOf } from "./press.js"
import { headOf, type Kept, kept, settingsOf } from "./store.js"

export type Part = Pick<Piece, "at" | "frames"> & { readonly load: () => Promise<Kept> }

const queuedFrames = 3
const noGlance = new Uint8Array(0)

async function wholeOf(key: string): Promise<Kept> {
  const held = await kept(key)
  if (held === null) throw new Error("a drawn piece is gone")
  return held
}

async function shapesIn(pieces: readonly Piece[]): Promise<number> {
  const shapes = new Set<string>()
  for (const { key } of pieces) {
    const head = await headOf(key)
    if (head !== null) shapes.add((head.description ?? []).join())
  }
  return shapes.size
}

async function pressedAsOne(
  pieces: readonly Piece[],
  quality: Quality,
  fps: number,
  signal?: AbortSignal,
): Promise<Kept> {
  const press = pressOf(quality, fps)
  const turn = turns()
  const timeOf = (frame: number) => Math.round((frame * 1e6) / fps)

  async function follow(piece: Piece) {
    const { head, packets } = await wholeOf(piece.key)
    const ends = piece.at + piece.frames
    const decoder = new VideoDecoder({
      output(frame) {
        const index = Math.round((frame.timestamp * fps) / 1e6)
        try {
          if (index < ends) press.add({ frame, glance: noGlance }, index)
          else frame.close()
        } catch {
          frame.close()
        }
      },
      error: () => undefined,
    })
    try {
      decoder.configure(settingsOf(head))
      for (const [index, data] of packets.entries()) {
        while (decoder.decodeQueueSize > queuedFrames || press.waiting() > queuedFrames) await turn()
        signal?.throwIfAborted()
        const type = head.keys[index] === 1 ? "key" : "delta"
        decoder.decode(new EncodedVideoChunk({ type, timestamp: timeOf(piece.at + head.times[index]!), data }))
      }
      await decoder.flush()
    } finally {
      if (decoder.state !== "closed") decoder.close()
    }
  }

  try {
    for (const piece of pieces) await follow(piece)
    return await press.finish()
  } finally {
    press.drop()
  }
}

export async function partsOf(
  pieces: readonly Piece[],
  quality: Quality,
  fps: number,
  signal?: AbortSignal,
): Promise<readonly Part[]> {
  if ((await shapesIn(pieces)) < 2)
    return pieces.map(({ key, at, frames }) => ({ at, frames, load: async () => wholeOf(key) }))
  const frames = Math.max(...pieces.map((piece) => piece.at + piece.frames))
  return [{ at: 0, frames, load: async () => pressedAsOne(pieces, quality, fps, signal) }]
}
