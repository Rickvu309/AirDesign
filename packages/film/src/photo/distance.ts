export const cells = 512

const outside = 1e9

function nearest(line: Float64Array, valley: Int32Array, edge: Float64Array, write: (at: number, far: number) => void) {
  const cross = (q: number, v: number) => (line[q]! + q * q - (line[v]! + v * v)) / (2 * q - 2 * v)
  let k = 0
  valley[0] = 0
  edge[0] = -outside
  edge[1] = outside
  for (let q = 1; q < cells; q++) {
    let s = cross(q, valley[k]!)
    while (s <= edge[k]!) s = cross(q, valley[--k]!)
    valley[++k] = q
    edge[k] = s
    edge[k + 1] = outside
  }
  k = 0
  for (let q = 0; q < cells; q++) {
    while (edge[k + 1]! < q) k++
    write(q, (q - valley[k]!) ** 2 + line[valley[k]!]!)
  }
}

export function distanceInside(mask: Uint8Array): Float32Array {
  const field = Float32Array.from(mask, (inside) => (inside ? 1e6 : 0))
  const line = new Float64Array(cells)
  const valley = new Int32Array(cells)
  const edge = new Float64Array(cells + 1)
  for (const [step, stride] of [
    [cells, 1],
    [1, cells],
  ] as const)
    for (let row = 0; row < cells; row++) {
      for (let at = 0; at < cells; at++) line[at] = field[row * stride + at * step]!
      nearest(line, valley, edge, (at, far) => {
        field[row * stride + at * step] = far
      })
    }
  return field.map(Math.sqrt)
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
