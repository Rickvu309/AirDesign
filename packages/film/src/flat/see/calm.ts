const apart = 4
const shows = 3
const shares = { still: 0.0008, big: 0.03, empty: 0.0003, holds: 0.05 } as const

export type Glance = Uint8ClampedArray

const differs = (one: Glance, other: Glance, at: number, from: number, most: number) =>
  Math.abs(one[at]! - other[from]!) > most ||
  Math.abs(one[at + 1]! - other[from + 1]!) > most ||
  Math.abs(one[at + 2]! - other[from + 2]!) > most

export function changedIn(one: Glance, other: Glance): number {
  let count = 0
  for (let at = 0; at < one.length; at += 4) if (differs(one, other, at, at, apart)) count += 1
  return (count * 4) / one.length
}

function groundIn(glance: Glance): number {
  const counts = new Map<number, { count: number; readonly at: number }>()
  let most = { count: 0, at: 0 }
  for (let at = 0; at < glance.length; at += 4) {
    const colour = (glance[at]! << 16) | (glance[at + 1]! << 8) | glance[at + 2]!
    const held = counts.get(colour) ?? { count: 0, at }
    held.count += 1
    counts.set(colour, held)
    if (held.count > most.count) most = held
  }
  return most.at
}

export function isEmpty(glance: Glance): boolean {
  const ground = groundIn(glance)
  let count = 0
  for (let at = 0; at < glance.length; at += 4) if (differs(glance, glance, at, ground, shows)) count += 1
  return (count * 4) / glance.length < shares.empty
}

export function holdsThrough(last: Glance, first: Glance): boolean {
  const ground = groundIn(last)
  let [content, held] = [0, 0]
  for (let at = 0; at < last.length; at += 4) {
    if (!differs(last, last, at, ground, shows)) continue
    content += 1
    if (!differs(last, first, at, at, apart)) held += 1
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
