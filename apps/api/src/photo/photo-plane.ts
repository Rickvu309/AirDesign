import { clamp } from "./photo-color.js"

export type Plane = { readonly data: Float32Array; readonly width: number; readonly height: number }

export const planeOf = (width: number, height: number): Plane => ({
  data: new Float32Array(width * height),
  width,
  height,
})

type Run = readonly [from: number, to: number]

export function runsOf(length: number, on: (at: number) => boolean): readonly Run[] {
  const runs: Run[] = []
  let from = -1
  for (let at = 0; at <= length; at += 1) {
    const held = at < length && on(at)
    if (held && from < 0) from = at
    if (held || from < 0) continue
    runs.push([from, at])
    from = -1
  }
  return runs
}

export const widest = (runs: readonly Run[]): Run | undefined =>
  runs.reduce<Run | undefined>((best, run) => (best && best[1] - best[0] >= run[1] - run[0] ? best : run), undefined)

export function alongLine(x: number, from: ArrayLike<number>, to: ArrayLike<number>): number {
  const last = from.length - 1
  if (x <= from[0]!) return to[0]!
  if (x >= from[last]!) return to[last]!
  let low = 0
  let high = last
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (from[middle]! <= x) low = middle
    else high = middle
  }
  return to[low]! + ((to[high]! - to[low]!) * (x - from[low]!)) / (from[high]! - from[low]!)
}

export function softLine(values: ArrayLike<number>, sigma: number): Float64Array {
  const kernel = bell(sigma)
  const reach = (kernel.length - 1) / 2
  return Float64Array.from({ length: values.length }, (_, at) => {
    let sum = 0
    for (let step = -reach; step <= reach; step += 1)
      sum += values[clamp(at + step, 0, values.length - 1)]! * kernel[step + reach]!
    return sum
  })
}

function bell(sigma: number): Float64Array {
  const reach = Math.floor(4 * sigma + 0.5)
  const kernel = Float64Array.from({ length: 2 * reach + 1 }, (_, at) =>
    Math.exp(-((at - reach) ** 2) / (2 * sigma ** 2)),
  )
  const sum = kernel.reduce((total, value) => total + value, 0)
  return kernel.map((value) => value / sum)
}

function softRows({ data, width, height }: Plane, kernel: Float64Array): Plane {
  const reach = (kernel.length - 1) / 2
  const out = planeOf(width, height)
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const value = data[y * width + x]!
      if (value === 0) continue
      const last = Math.min(width - 1, x + reach)
      for (let to = Math.max(0, x - reach); to <= last; to += 1)
        out.data[y * width + to]! += value * kernel[to - x + reach]!
    }
  return out
}

function softColumns({ data, width, height }: Plane, kernel: Float64Array): Plane {
  const reach = (kernel.length - 1) / 2
  const out = planeOf(width, height)
  for (let y = 0; y < height; y += 1) {
    const row = data.subarray(y * width, (y + 1) * width)
    if (!row.some((value) => value !== 0)) continue
    for (let to = Math.max(0, y - reach); to <= Math.min(height - 1, y + reach); to += 1) {
      const weight = kernel[to - y + reach]!
      for (let x = 0; x < width; x += 1) out.data[to * width + x]! += row[x]! * weight
    }
  }
  return out
}

export const softened = (plane: Plane, down: number, across: number): Plane =>
  softRows(softColumns(plane, bell(down)), bell(across))

type Reach = { readonly low: Int32Array; readonly part: Float32Array }

function placesOf(length: number, shift: number): Reach {
  const low = new Int32Array(length)
  const part = new Float32Array(length)
  for (let at = 0; at < length; at += 1) {
    const place = clamp(at + 0.5 + shift, 0, length)
    low[at] = Math.min(Math.floor(place), length - 1)
    part[at] = place - low[at]!
  }
  return { low, part }
}

function boxedRows({ data, width, height }: Plane, reach: number): Plane {
  const out = planeOf(width, height)
  const from = placesOf(width, -reach)
  const to = placesOf(width, reach)
  const share = 1 / (2 * reach)
  const sums = new Float64Array(width + 1)
  for (let y = 0; y < height; y += 1) {
    const row = y * width
    for (let x = 0; x < width; x += 1) sums[x + 1] = sums[x]! + data[row + x]!
    if (sums[width] === 0) continue
    for (let x = 0; x < width; x += 1) {
      const a = from.low[x]!
      const b = to.low[x]!
      const start = sums[a]! + data[row + a]! * from.part[x]!
      out.data[row + x] = (sums[b]! + data[row + b]! * to.part[x]! - start) * share
    }
  }
  return out
}

function boxedColumns({ data, width, height }: Plane, reach: number): Plane {
  const out = planeOf(width, height)
  const from = placesOf(height, -reach)
  const to = placesOf(height, reach)
  const share = 1 / (2 * reach)
  const sums = new Float64Array(width * (height + 1))
  for (let at = 0; at < data.length; at += 1) sums[at + width] = sums[at]! + data[at]!
  for (let y = 0; y < height; y += 1) {
    const a = from.low[y]! * width
    const b = to.low[y]! * width
    const first = from.part[y]!
    const last = to.part[y]!
    for (let x = 0; x < width; x += 1)
      out.data[y * width + x] = (sums[b + x]! + data[b + x]! * last - sums[a + x]! - data[a + x]! * first) * share
  }
  return out
}

export function smeared(plane: Plane, down: number, across: number): Plane {
  let out = plane
  for (let pass = 0; pass < 3; pass += 1) out = boxedColumns(boxedRows(out, Math.max(across, 0.5)), Math.max(down, 0.5))
  return out
}

type Filter = { readonly reach: number; readonly at: (x: number) => number }

export const evenly: Filter = { reach: 0.5, at: (x) => (x > -0.5 && x <= 0.5 ? 1 : 0) }
export const curved: Filter = {
  reach: 2,
  at: (raw) => {
    const x = Math.abs(raw)
    if (x < 1) return (1.5 * x - 2.5) * x * x + 1
    return x < 2 ? ((-0.5 * x + 2.5) * x - 4) * x + 2 : 0
  },
}

function stretched(plane: Plane, length: number, across: boolean, filter: Filter): Plane {
  const from = across ? plane.width : plane.height
  const out = across ? planeOf(length, plane.height) : planeOf(plane.width, length)
  const scale = from / length
  const wide = Math.max(1, scale)
  const parts = Array.from({ length }, (_, at) => {
    const center = (at + 0.5) * scale
    const first = Math.max(0, Math.trunc(center - filter.reach * wide + 0.5))
    const last = Math.min(from, Math.trunc(center + filter.reach * wide + 0.5))
    const weights = Array.from({ length: last - first }, (_unused, step) =>
      filter.at((step + first - center + 0.5) / wide),
    )
    const sum = weights.reduce((total, weight) => total + weight, 0)
    return { first, weights: weights.map((weight) => weight / sum) }
  })
  const read = across ? 1 : plane.width
  const write = across ? 1 : out.width
  const lines = across ? plane.height : plane.width
  for (let line = 0; line < lines; line += 1) {
    const start = across ? line * plane.width : line
    const target = across ? line * out.width : line
    for (const [at, { first, weights }] of parts.entries()) {
      let sum = 0
      for (let step = 0; step < weights.length; step += 1)
        sum += plane.data[start + (first + step) * read]! * weights[step]!
      out.data[target + at * write] = sum
    }
  }
  return out
}

export const resized = (plane: Plane, width: number, height: number, filter: Filter): Plane =>
  stretched(stretched(plane, width, true, filter), height, false, filter)
