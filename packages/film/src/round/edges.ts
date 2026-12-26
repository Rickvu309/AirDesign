export type Picture = {
  readonly data: Uint8Array | Uint8ClampedArray
  readonly width: number
  readonly height: number
}
export type Circle = { readonly x: number; readonly y: number; readonly r: number }
type Plane = { readonly seen: Float32Array; readonly wide: number; readonly high: number }
export type Edges = {
  readonly across: Float32Array
  readonly down: Float32Array
  readonly power: Float32Array
  readonly wide: number
  readonly high: number
}
export type Levels = { readonly strong: number; readonly weak: number }

const lifted = (value: number) => 255 * ((value + 6) / 261) ** 0.6

export function shrunk({ data, width, height }: Picture, wide: number): Plane {
  const high = Math.max(1, Math.round((height * wide) / width))
  const seen = new Float32Array(wide * high * 3)
  const span = (at: number, whole: number, parts: number) => {
    const from = Math.floor((at * whole) / parts)
    const to = Math.max(from + 1, Math.floor(((at + 1) * whole) / parts))
    return { from, to, step: Math.max(1, (to - from) >> 2) }
  }
  for (let y = 0; y < high; y++)
    for (let x = 0; x < wide; x++) {
      const [rows, columns] = [span(y, height, high), span(x, width, wide)]
      const sum = [0, 0, 0]
      let count = 0
      for (let row = rows.from; row < rows.to; row += rows.step)
        for (let column = columns.from; column < columns.to; column += columns.step) {
          const at = (row * width + column) * 4
          for (let part = 0; part < 3; part++) sum[part]! += data[at + part]!
          count++
        }
      const [red, green, blue] = sum.map((part) => lifted(part / count)) as [number, number, number]
      seen.set(
        [0.3 * red + 0.59 * green + 0.11 * blue, 0.6 * (red - green), 0.35 * (blue - (red + green) / 2)],
        (y * wide + x) * 3,
      )
    }
  return { seen, wide, high }
}

function softenedAlong({ seen, wide, high }: Plane, down: boolean): Plane {
  const soft = new Float32Array(seen.length)
  const [step, last] = down ? [wide * 3, high - 1] : [3, wide - 1]
  for (let y = 0; y < high; y++)
    for (let x = 0; x < wide; x++) {
      const at = (y * wide + x) * 3
      const place = down ? y : x
      const [before, after] = [place > 0 ? at - step : at, place < last ? at + step : at]
      for (let part = 0; part < 3; part++)
        soft[at + part] = 0.25 * seen[before + part]! + 0.5 * seen[at + part]! + 0.25 * seen[after + part]!
    }
  return { seen: soft, wide, high }
}

export function softened(plane: Plane, times: number): Plane {
  let soft = plane
  for (let time = 0; time < times; time++) soft = softenedAlong(softenedAlong(soft, false), true)
  return soft
}

export function edgesOf({ seen, wide, high }: Plane): Edges {
  const [across, down, power] = [0, 0, 0].map(() => new Float32Array(wide * high)) as [
    Float32Array,
    Float32Array,
    Float32Array,
  ]
  for (let y = 1; y < high - 1; y++)
    for (let x = 1; x < wide - 1; x++) {
      const at = y * wide + x
      for (let part = 0; part < 3; part++) {
        const right = seen[(at + 1) * 3 + part]! - seen[(at - 1) * 3 + part]!
        const under = seen[(at + wide) * 3 + part]! - seen[(at - wide) * 3 + part]!
        const steep = Math.hypot(right, under)
        if (steep <= power[at]!) continue
        power[at] = steep
        across[at] = right / steep
        down[at] = under / steep
      }
    }
  return { across, down, power, wide, high }
}

export const within = ({ wide, high }: Edges, x: number, y: number): boolean =>
  x >= 1 && y >= 1 && x < wide - 1 && y < high - 1

export const facing = ({ across, down }: Edges, at: number, x: number, y: number): number =>
  Math.abs(across[at]! * x + down[at]! * y)

export function levelsOf({ power }: Edges): Levels {
  const sorted = Float32Array.from(power).sort()
  const share = (part: number) => sorted[Math.floor(sorted.length * part)]!
  return { strong: Math.max(8, share(0.93)), weak: Math.max(3, share(0.74)) }
}
