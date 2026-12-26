type Small = { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray }

const apart = 4
const shows = 6
const shares = { still: 0.0008, big: 0.03, empty: 0.002, holds: 0.05 } as const

const greyAt = (data: Uint8ClampedArray, at: number) =>
  (data[at * 4]! * 77 + data[at * 4 + 1]! * 150 + data[at * 4 + 2]! * 29) >> 8

export function greyOf({ width, height, data }: Small): Uint8Array {
  const grey = new Uint8Array(width * height)
  for (let at = 0; at < grey.length; at += 1) grey[at] = greyAt(data, at)
  return grey
}

export function changedIn(one: Uint8Array, other: Uint8Array): number {
  let count = 0
  for (let at = 0; at < one.length; at += 1) if (Math.abs(one[at]! - other[at]!) > apart) count += 1
  return count / one.length
}

function groundIn(grey: Uint8Array): number {
  const counts = new Uint32Array(256)
  for (const value of grey) counts[value]! += 1
  return counts.indexOf(Math.max(...counts))
}

export function isEmpty(grey: Uint8Array): boolean {
  const ground = groundIn(grey)
  return grey.reduce((sum, value) => sum + (Math.abs(value - ground) > shows ? 1 : 0), 0) < grey.length * shares.empty
}

export function holdsThrough(last: Uint8Array, first: Uint8Array): boolean {
  const ground = groundIn(last)
  let [content, held] = [0, 0]
  for (const [at, value] of last.entries()) {
    if (Math.abs(value - ground) <= shows) continue
    content += 1
    if (Math.abs(value - first[at]!) <= apart) held += 1
  }
  return content > 0 && held / content >= shares.holds
}

export const barely = shares.still
export const isStill = (change: number): boolean => change < shares.still

export type Calm = { readonly still: number; readonly small: number; readonly big: number }

export function calmOf(changes: readonly { readonly change: number; readonly beats: number }[]): Calm {
  const total = changes.reduce((sum, { beats }) => sum + beats, 0)
  const share = (holds: (change: number) => boolean) =>
    changes.reduce((sum, { change, beats }) => sum + (holds(change) ? beats : 0), 0) / Math.max(1e-6, total)
  const [still, big] = [share(isStill), share((change) => change >= shares.big)]
  return { still, small: 1 - still - big, big }
}
