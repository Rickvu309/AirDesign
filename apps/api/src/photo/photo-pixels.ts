export type Pixels = { readonly data: Uint8Array; readonly width: number; readonly height: number }

type Share = { readonly at: number; readonly weight: number }

function sharesOf(from: number, to: number): readonly (readonly Share[])[] {
  const scale = from / to
  return Array.from({ length: to }, (_, index) => {
    const start = index * scale
    const end = Math.min(from, start + scale)
    const shares: Share[] = []
    for (let at = Math.floor(start); at < end; at += 1) {
      const weight = Math.min(end, at + 1) - Math.max(start, at)
      if (weight > 1e-6) shares.push({ at, weight: weight / (end - start) })
    }
    return shares
  })
}

export function shrunk({ data, width, height }: Pixels, side: number): Pixels {
  const scale = Math.min(1, side / Math.max(width, height))
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  if (w === width && h === height) return { data, width, height }
  const across = sharesOf(width, w)
  const down = sharesOf(height, h)
  const out = new Uint8Array(w * h * 4)
  const row = new Float64Array(w * 4)
  for (const [y, rows] of down.entries()) {
    row.fill(0)
    for (const { at: from, weight } of rows)
      for (let x = 0; x < w; x += 1)
        for (const share of across[x]!) {
          const pixel = (from * width + share.at) * 4
          const part = weight * share.weight
          for (let channel = 0; channel < 4; channel += 1) row[x * 4 + channel]! += data[pixel + channel]! * part
        }
    for (let index = 0; index < row.length; index += 1) out[y * w * 4 + index] = Math.round(row[index]!)
  }
  return { data: out, width: w, height: h }
}

export function throughTable({ data, width, height }: Pixels, table: Float32Array, points: number): Pixels {
  const cell = new Int32Array(256)
  const part = new Float32Array(256)
  for (let value = 0; value < 256; value += 1) {
    const at = (value / 255) * (points - 1)
    cell[value] = Math.min(Math.floor(at), points - 2)
    part[value] = at - cell[value]!
  }
  const red = points * points * 3
  const green = points * 3
  const out = new Uint8Array(data.length)
  for (let at = 0; at < data.length; at += 4) {
    const r = data[at]!
    const g = data[at + 1]!
    const b = data[at + 2]!
    const x = part[r]!
    const y = part[g]!
    const z = part[b]!
    const near = cell[r]! * red + cell[g]! * green + cell[b]! * 3
    const w00 = (1 - x) * (1 - y)
    const w01 = (1 - x) * y
    const w10 = x * (1 - y)
    const w11 = x * y
    for (let channel = 0; channel < 3; channel += 1) {
      const from = near + channel
      const low =
        w00 * table[from]! + w01 * table[from + green]! + w10 * table[from + red]! + w11 * table[from + red + green]!
      const high =
        w00 * table[from + 3]! +
        w01 * table[from + green + 3]! +
        w10 * table[from + red + 3]! +
        w11 * table[from + red + green + 3]!
      out[at + channel] = ((1 - z) * low + z * high) * 255 + 0.5
    }
    out[at + 3] = data[at + 3]!
  }
  return { data: out, width, height }
}
