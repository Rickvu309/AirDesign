import type { PicturesFound } from "../source.js"

export const ask = { query: "hanoi", orientation: undefined, count: 6 }
export const photosOf = (found: PicturesFound) => {
  if (!found.ok) throw new Error(found.refusal)
  return found.photos
}
