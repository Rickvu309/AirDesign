import { isBlack, looker } from "./by-hand.js"
import { bytesIn, gridFor } from "./glance.js"
import type { Piece } from "./pieces.js"
import { glancesOf, kept, settingsOf } from "./store.js"

export class BlackVideo extends Error {
  override readonly name = "BlackVideo"
}

async function turnedBlack(key: string, looksBlack: ReturnType<typeof looker>): Promise<boolean> {
  const [found, glances] = await Promise.all([kept(key), glancesOf(key)])
  if (found === null || glances === null) return false
  const { head, packets } = found
  const bytes = bytesIn(gridFor(head.width, head.height))
  const at = head.keys.lastIndexOf(1)
  const frame = head.times[at]
  if (frame === undefined || isBlack(glances.subarray(frame * bytes, (frame + 1) * bytes))) return false
  let black = false
  const decoder = new VideoDecoder({
    output(picture) {
      black = looksBlack(picture)
      picture.close()
    },
    error: () => undefined,
  })
  try {
    decoder.configure(settingsOf(head))
    decoder.decode(new EncodedVideoChunk({ type: "key", timestamp: 0, data: packets[at]! }))
    await decoder.flush()
  } catch {
    return false
  } finally {
    if (decoder.state !== "closed") decoder.close()
  }
  return black
}

export async function refuseBlack(pieces: readonly Piece[], signal?: AbortSignal): Promise<void> {
  const looksBlack = looker()
  for (const key of new Set(pieces.map((piece) => piece.key))) {
    signal?.throwIfAborted()
    if (await turnedBlack(key, looksBlack)) throw new BlackVideo("the pictures came out black")
  }
}
