type Weights = { readonly from: Int32Array; readonly count: number; readonly weights: Float32Array }

export type Shape = { readonly width: number; readonly height: number; readonly channels: number }

function weightsFor(
  size: number,
  count: number,
  at: (index: number, put: (from: number, weight: number) => void) => void,
) {
  const from = new Int32Array(size)
  const weights = new Float32Array(size * count)
  for (let index = 0; index < size; index += 1) {
    let taken = 0
    let total = 0
    at(index, (source, weight) => {
      if (taken === 0) from[index] = source
      weights[index * count + taken] = weight
      taken += 1
      total += weight
    })
    for (let each = 0; each < count; each += 1) weights[index * count + each]! /= total
  }
  return { from, count, weights }
}

export function triangle(source: number, size: number): Weights {
  const scale = source / size
  const reach = Math.max(scale, 1)
  return weightsFor(size, Math.ceil(reach) * 2 + 1, (index, put) => {
    const centre = (index + 0.5) * scale
    const last = Math.min(source, Math.trunc(centre + reach + 0.5))
    for (let at = Math.max(0, Math.trunc(centre - reach + 0.5)); at < last; at += 1)
      put(at, Math.max(0, 1 - Math.abs((at - centre + 0.5) / reach)))
  })
}

function area(source: number, size: number): Weights {
  const scale = source / size
  return weightsFor(size, Math.ceil(scale) + 1, (index, put) => {
    const start = index * scale
    const end = Math.min(source, start + scale)
    for (let at = Math.floor(start); at < end; at += 1) {
      const covered = Math.min(end, at + 1) - Math.max(start, at)
      if (covered > 1e-3) put(at, covered)
    }
  })
}

const sharpness = -0.75

function cubicWeight(distance: number): number {
  const far = Math.abs(distance)
  if (far <= 1) return ((sharpness + 2) * far - (sharpness + 3)) * far * far + 1
  if (far >= 2) return 0
  return ((sharpness * far - 5 * sharpness) * far + 8 * sharpness) * far - 4 * sharpness
}

export function cubic(source: number, size: number): Weights {
  const scale = source / size
  return weightsFor(size, 4, (index, put) => {
    const centre = (index + 0.5) * scale - 0.5
    const first = Math.floor(centre) - 1
    const held = new Map<number, number>()
    for (let at = first; at < first + 4; at += 1) {
      const inside = Math.min(source - 1, Math.max(0, at))
      held.set(inside, (held.get(inside) ?? 0) + cubicWeight(at - centre))
    }
    for (const [at, weight] of held) put(at, weight)
  })
}

export const shrinkOrGrow = (source: number, size: number): Weights =>
  size < source ? area(source, size) : cubic(source, size)

type Samples = Uint8Array | Uint8ClampedArray | Float32Array

export function resample<Into extends Uint8ClampedArray | Float32Array>(
  source: Samples,
  { width, height, channels }: Shape,
  across: Weights,
  down: Weights,
  into: new (length: number) => Into,
): Into {
  const newWidth = across.from.length
  const newHeight = down.from.length
  const rows = new into(newWidth * height * channels)
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < newWidth; x += 1) {
      const first = (y * width + across.from[x]!) * channels
      const own = x * across.count
      const reach = Math.min(across.count, width - across.from[x]!)
      for (let channel = 0; channel < channels; channel += 1) {
        let sum = 0
        for (let each = 0; each < reach; each += 1)
          sum += source[first + each * channels + channel]! * across.weights[own + each]!
        rows[(y * newWidth + x) * channels + channel] = sum
      }
    }
  const line = newWidth * channels
  const out = new into(line * newHeight)
  const sums = new Float64Array(line)
  for (let y = 0; y < newHeight; y += 1) {
    sums.fill(0)
    for (let each = 0; each < down.count; each += 1) {
      const weight = down.weights[y * down.count + each]!
      if (weight === 0) continue
      const first = (down.from[y]! + each) * line
      for (let at = 0; at < line; at += 1) sums[at]! += rows[first + at]! * weight
    }
    out.set(sums, y * line)
  }
  return out
}
