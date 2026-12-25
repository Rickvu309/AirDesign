import type { PicturesFound } from "../source.js"

export const ask = { query: "hanoi", orientation: undefined, count: 6 }
export const photosOf = (found: PicturesFound) => {
  if (!found.ok) throw new Error(found.refusal)
  return found.photos
}

export function png(width: number, height: number): Uint8Array {
  const bytes = Buffer.alloc(33)
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82])
  bytes.writeUInt32BE(width, 16)
  bytes.writeUInt32BE(height, 20)
  bytes.set([8, 6], 24)
  return bytes
}
