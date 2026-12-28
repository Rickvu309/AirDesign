import type { Track } from "./shot.js"

export const startsShown = (tracks: readonly Track[] = []) =>
  tracks.every(({ by, part, keys: [first] }) => {
    const { opacity = 1, scale = 1, reveal = 1, x = 0, y = 0 } = first ?? {}
    return by === undefined && part === undefined && opacity > 0 && scale > 0 && reveal >= 1 && x === 0 && y === 0
  })
