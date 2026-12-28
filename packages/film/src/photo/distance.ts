export const cells = 512

const outside = 1e9

type Valleys = { readonly line: Float64Array; readonly at: Int32Array; readonly edge: Float64Array }

function nearest(field: Float32Array, from: number, step: number, { line, at: valley, edge }: Valleys) {
  const first = field[from]!
  let same = true
  for (let at = 0; at < cells; at++) {
    const far = field[from + at * step]!
    line[at] = far
    if (far !== first) same = false
  }
  if (same) return
  let k = 0
  valley[0] = 0
  edge[0] = -outside
  edge[1] = outside
  for (let q = 1; q < cells; q++) {
    const high = line[q]! + q * q
    let v = valley[k]!
    let s = (high - (line[v]! + v * v)) / (2 * q - 2 * v)
    while (s <= edge[k]!) {
      v = valley[--k]!
      s = (high - (line[v]! + v * v)) / (2 * q - 2 * v)
    }
    valley[++k] = q
    edge[k] = s
    edge[k + 1] = outside
  }
  k = 0
  for (let q = 0; q < cells; q++) {
    while (edge[k + 1]! < q) k++
    const v = valley[k]!
    field[from + q * step] = (q - v) * (q - v) + line[v]!
  }
}

export function distanceInside(mask: Uint8Array): Float32Array {
  const field = new Float32Array(cells * cells)
  for (let at = 0; at < field.length; at++) field[at] = mask[at] ? 1e6 : 0
  const valleys = { line: new Float64Array(cells), at: new Int32Array(cells), edge: new Float64Array(cells + 1) }
  for (let row = 0; row < cells; row++) nearest(field, row, cells, valleys)
  for (let row = 0; row < cells; row++) nearest(field, row * cells, 1, valleys)
  for (let at = 0; at < field.length; at++) field[at] = Math.sqrt(field[at]!)
  return field
}

const rim = 3
const seen = 110

export function maskOf({ data }: Pick<ImageData, "data">): Uint8Array {
  return Uint8Array.from({ length: cells * cells }, (_, at) => {
    const [x, y] = [at % cells, Math.floor(at / cells)]
    const near = Math.min(x, y, cells - 1 - x, cells - 1 - y)
    return near >= rim && data[at * 4 + 3]! > seen ? 1 : 0
  })
}

const nearEdge = 3

export function outlineOf(mask: Uint8Array, inside: Float32Array, picture?: Pick<ImageData, "data">): Float32Array {
  const beyond = distanceInside(mask.map((is) => 1 - is))
  const edge = inside.map((far, at) => (mask[at] ? far - 0.5 : 0.5 - beyond[at]!))
  if (picture === undefined) return softened(edge, 2)
  const soft = softened(
    Float32Array.from(mask, (_, at) => picture.data[at * 4 + 3]! / 255),
    3,
  )
  return softened(
    edge.map((far, at) => {
      const cover = soft[at]!
      return Math.abs(far) < nearEdge && cover > 0.03 && cover < 0.97 ? (cover - 0.45) * 3.4 : far
    }),
    1,
  )
}

function softened(field: Float32Array, rounds: number): Float32Array {
  let from = Float32Array.from(field)
  let into = new Float32Array(cells * cells)
  for (let round = 0; round < rounds * 2; round++) {
    const [step, stride] = round % 2 ? [cells, 1] : [1, cells]
    for (let row = 0; row < cells; row++)
      for (let at = 0; at < cells; at++) {
        const here = row * stride + at * step
        const before = at > 0 ? from[here - step]! : from[here]!
        const after = at < cells - 1 ? from[here + step]! : from[here]!
        into[here] = (before + 2 * from[here]! + after) / 4
      }
    ;[from, into] = [into, from]
  }
  return from
}
