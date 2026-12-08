export type Range = readonly [least: number, most: number]

export const held = (value: number, [least, most]: Range) => Math.min(Math.max(value, least), most)

export function fillShares<T>(fills: readonly T[], room: number, range: (fill: T) => Range): ReadonlyMap<T, number> {
  const shares = new Map<T, number>()
  let open = fills
  let left = room
  for (;;) {
    const even = open.length === 0 ? 0 : Math.max(0, left) / open.length
    const stopped = open.filter((fill) => held(even, range(fill)) !== even)
    if (stopped.length === 0) {
      for (const fill of open) shares.set(fill, even)
      return shares
    }
    for (const fill of stopped) {
      shares.set(fill, held(even, range(fill)))
      left -= shares.get(fill)!
    }
    open = open.filter((fill) => !shares.has(fill))
  }
}
