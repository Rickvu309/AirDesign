export type Field = { readonly wide: number; readonly high: number; readonly near: Float32Array }
export type Land = Field & {
  readonly bank: Uint8Array
  readonly from: Int32Array
  readonly rim: Int32Array
  readonly behind: Float32Array
  readonly ground: Float32Array
}

const floor = 0.03
const jump = 0.3
const alike = 0.12
const ring = 1.15
const bins = 96
const clear = 4
const faint = 0.02
const lap = 4

const apart = (a: number, b: number) => Math.log((Math.max(a, b) + floor) / (Math.min(a, b) + floor))

export const torn = (...corners: readonly number[]): boolean => apart(Math.max(...corners), Math.min(...corners)) > jump

function around({ wide, high }: Field, at: number, reach: number, see: (at: number) => void) {
  const x = at % wide
  const y = Math.floor(at / wide)
  for (let row = Math.max(0, y - reach); row <= Math.min(high - 1, y + reach); row++)
    for (let column = Math.max(0, x - reach); column <= Math.min(wide - 1, x + reach); column++)
      see(row * wide + column)
}

function sharpened(field: Field): Field {
  const { near } = field
  const next = near.map((own, at) => {
    let [low, top] = [own, own]
    around(field, at, 2, (beside) => {
      low = Math.min(low, near[beside]!)
      top = Math.max(top, near[beside]!)
    })
    if (apart(low, top) < jump) return own
    return apart(own, low) < apart(own, top) ? low : top
  })
  return { ...field, near: next }
}

function calmed(field: Field): Field {
  const { near } = field
  const nine: number[] = []
  return {
    ...field,
    near: near.map((_, at) => {
      nine.length = 0
      around(field, at, 1, (beside) => nine.push(near[beside]!))
      const middle = nine.sort((a, b) => a - b)[nine.length >> 1]!
      return middle < faint ? 0 : middle
    }),
  }
}

function smoothed(field: Field, rounds: number): Field {
  let { near } = field
  for (let round = 0; round < rounds; round++) {
    const from = near
    near = from.map((own, at) => {
      let sum = 0
      let count = 0
      around(field, at, 1, (beside) => {
        if (apart(own, from[beside]!) > alike) return
        sum += from[beside]!
        count++
      })
      return sum / count
    })
  }
  return { ...field, near }
}

function besideNearer(field: Field): Uint8Array {
  const { near } = field
  return Uint8Array.from(near, (own, at) => {
    let found = 0
    around(field, at, lap, (beside) => {
      if (near[beside]! > own && torn(near[beside]!, own)) found = 1
    })
    return found
  })
}

function sourcesOf(field: Field, bank: Uint8Array, reach: number): Int32Array {
  const { near } = field
  const from = new Int32Array(near.length).fill(-1)
  let edge: number[] = []
  for (let at = 0; at < near.length; at++) {
    if (bank[at] === 1) continue
    let far = near[at]!
    around(field, at, 1, (beside) => (far = Math.min(far, near[beside]!)))
    if (!torn(near[at]!, far)) continue
    let source = at
    around(field, at, 3, (beside) => {
      if (near[beside]! < near[source]!) source = beside
    })
    from[at] = source
    edge.push(at)
  }
  for (let step = 0; step < reach && edge.length > 0; step++) {
    const next: number[] = []
    for (const at of edge)
      around(field, at, 1, (beside) => {
        const source = from[at]!
        if (from[beside]! >= 0 || bank[beside] === 1 || near[beside]! < near[source]! * ring + 0.01) return
        from[beside] = source
        next.push(beside)
      })
    edge = next
  }
  return from
}

function rimOf(field: Field): Int32Array {
  const { near, wide, high } = field
  return Int32Array.from(near, (own, at) => {
    const [x, y] = [at % wide, Math.floor(at / wide)]
    let [across, down, count] = [0, 0, 0]
    around(field, at, 2, (beside) => {
      if (near[beside]! <= own || !torn(near[beside]!, own)) return
      across += x - (beside % wide)
      down += y - Math.floor(beside / wide)
      count++
    })
    if (count === 0) return -1
    const long = Math.hypot(across, down) || 1
    const column = Math.min(wide - 1, Math.max(0, Math.round(x + (across / long) * clear)))
    const row = Math.min(high - 1, Math.max(0, Math.round(y + (down / long) * clear)))
    const source = row * wide + column
    return torn(near[source]!, own) ? -1 : source
  })
}

export function paintedFrom({ wide, high, near, from, rim }: Land, at: number): number {
  const source = from[at]!
  if (source < 0) return rim[at]! < 0 ? at : rim[at]!
  const x = 2 * (source % wide) - (at % wide)
  const y = 2 * Math.floor(source / wide) - Math.floor(at / wide)
  const mirrored = x < 0 || y < 0 || x >= wide || y >= high ? source : y * wide + x
  const alright = from[mirrored]! < 0 && !torn(near[mirrored]!, near[source]!)
  const found = alright ? mirrored : source
  return rim[found]! < 0 ? found : rim[found]!
}

function groundOf({ near, wide, high }: Field): Float32Array {
  const rows = Array.from({ length: bins }, (): number[] => [])
  for (let at = 0; at < near.length; at++) {
    const own = near[at]!
    if (own > 0.008)
      rows[Math.min(bins - 1, Math.floor(Math.sqrt(own) * bins))]!.push(Math.floor(at / wide) / (high - 1))
  }
  const table = new Float32Array(bins).fill(-1)
  for (const [bin, found] of rows.entries())
    if (found.length > near.length * 2e-4) table[bin] = found.sort((a, b) => a - b)[Math.floor(found.length * 0.97)]!
  let lowest = 1
  for (let bin = bins - 1; bin >= 0; bin--) {
    if (table[bin]! >= 0) lowest = Math.min(lowest, table[bin]!)
    table[bin] = lowest
  }
  return table
}

export function groundRow(ground: Float32Array, near: number): number {
  const at = Math.sqrt(Math.min(0.999, Math.max(0, near))) * bins - 0.5
  const bin = Math.min(bins - 2, Math.max(0, Math.floor(at)))
  const share = Math.min(1, Math.max(0, at - bin))
  return ground[bin]! + (ground[bin + 1]! - ground[bin]!) * share
}

export function landOf(field: Field, reach: number): Land {
  const clean = smoothed(sharpened(calmed(calmed(field))), 4)
  const bank = besideNearer(clean)
  const from = sourcesOf(clean, bank, reach)
  const behind = Float32Array.from(from, (source) => (source < 0 ? -1 : clean.near[source]!))
  return { ...clean, bank, from, rim: rimOf(clean), behind, ground: groundOf(clean) }
}
