const regular = 1e-5
const smallSide = 32
const smallRounds = 10
const bigRounds = 2

function mean(rgb: Uint8Array, alpha: Float32Array, counts: (opacity: number) => boolean): Float32Array {
  const sums = [0, 0, 0]
  let count = 0
  for (let at = 0; at < alpha.length; at += 1) {
    if (!counts(alpha[at]!)) continue
    count += 1
    for (let channel = 0; channel < 3; channel += 1) sums[channel]! += rgb[at * 3 + channel]! / 255
  }
  return Float32Array.from(sums, (sum) => sum / (count + 1e-5))
}

function nearest(source: Float32Array, from: Size, to: Size): Float32Array {
  const out = new Float32Array(to.width * to.height * 3)
  for (let y = 0; y < to.height; y += 1) {
    const row = Math.floor((y * from.height) / to.height) * from.width
    for (let x = 0; x < to.width; x += 1) {
      const at = (row + Math.floor((x * from.width) / to.width)) * 3
      const own = (y * to.width + x) * 3
      out[own] = source[at]!
      out[own + 1] = source[at + 1]!
      out[own + 2] = source[at + 2]!
    }
  }
  return out
}

type Size = { readonly width: number; readonly height: number }

const unit = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value)

export function cleanEdges(rgb: Uint8Array, alpha: Float32Array, full: Size): Uint8ClampedArray {
  let size: Size = { width: 1, height: 1 }
  let front = mean(rgb, alpha, (opacity) => opacity > 0.9)
  let back = mean(rgb, alpha, (opacity) => opacity < 0.1)
  const levels = Math.max(1, Math.ceil(Math.log2(Math.max(full.width, full.height))))
  for (let level = 0; level <= levels; level += 1) {
    const width = Math.round(full.width ** (level / levels))
    const height = Math.round(full.height ** (level / levels))
    front = nearest(front, size, { width, height })
    back = nearest(back, size, { width, height })
    size = { width, height }
    const columns = Int32Array.from({ length: width }, (_, x) => Math.floor((x * full.width) / width))
    const rows = Int32Array.from({ length: height }, (_, y) => Math.floor((y * full.height) / height) * full.width)
    const rounds = width <= smallSide && height <= smallSide ? smallRounds : bigRounds
    for (let round = 0; round < rounds; round += 1)
      for (let y = 0; y < height; y += 1) {
        const row = rows[y]!
        const rowAbove = rows[Math.max(0, y - 1)]!
        const rowBelow = rows[Math.min(height - 1, y + 1)]!
        for (let x = 0; x < width; x += 1) {
          const left = x === 0 ? x : x - 1
          const right = x === width - 1 ? x : x + 1
          const column = columns[x]!
          const source = row + column
          const opacity = alpha[source]!
          const rest = 1 - opacity
          const toLeft = regular + Math.abs(opacity - alpha[row + columns[left]!]!)
          const toRight = regular + Math.abs(opacity - alpha[row + columns[right]!]!)
          const toAbove = regular + Math.abs(opacity - alpha[rowAbove + column]!)
          const toBelow = regular + Math.abs(opacity - alpha[rowBelow + column]!)
          const pulls = toLeft + toRight + toAbove + toBelow
          const frontFront = opacity * opacity + pulls
          const backBack = rest * rest + pulls
          const both = opacity * rest
          const scale = 1 / (frontFront * backBack - both * both)
          const own = (y * width + x) * 3
          const atLeft = (y * width + left) * 3
          const atRight = (y * width + right) * 3
          const atAbove = y === 0 ? own : own - width * 3
          const atBelow = y === height - 1 ? own : own + width * 3
          for (let channel = 0; channel < 3; channel += 1) {
            const seen = rgb[source * 3 + channel]! / 255
            const frontSum =
              opacity * seen +
              toLeft * front[atLeft + channel]! +
              toRight * front[atRight + channel]! +
              toAbove * front[atAbove + channel]! +
              toBelow * front[atBelow + channel]!
            const backSum =
              rest * seen +
              toLeft * back[atLeft + channel]! +
              toRight * back[atRight + channel]! +
              toAbove * back[atAbove + channel]! +
              toBelow * back[atBelow + channel]!
            front[own + channel] = unit(scale * (backBack * frontSum - both * backSum))
            back[own + channel] = unit(scale * (frontFront * backSum - both * frontSum))
          }
        }
      }
  }
  const out = new Uint8ClampedArray(front.length)
  for (let at = 0; at < front.length; at += 1) out[at] = front[at]! * 255
  return out
}
