import {
  type Color,
  DataTexture,
  EquirectangularReflectionMapping,
  FloatType,
  LinearFilter,
  RepeatWrapping,
  RGBAFormat,
  Vector3,
} from "three"
import type { Air } from "../light/air.js"
import { clamp, fract } from "../pose/numbers.js"
import { type Plan, type Three, ways } from "./plan.js"

const across = 256
const down = 128
const keptColour = 0.45
const lobes = 5
const belowLeast = 0.8

type Photo = { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray }

const linear = (value: number) => ((value / 255 + 0.055) / 1.055) ** 2.4
const mirrored = (value: number) => {
  const turned = Math.abs(((value % 2) + 2) % 2)
  return turned > 1 ? 2 - turned : turned
}
const seenBy = ([red, green, blue]: readonly number[]) => red! * 0.21 + green! * 0.72 + blue! * 0.07

const faces: readonly Three[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
]

function guessed(air: Plan["air"], { x, y, z }: Vector3): number[] {
  const sum = [0, 0, 0]
  let all = 0
  faces.forEach(([a, b, c], at) => {
    const weight = Math.exp(lobes * (x * a + y * b + z * c))
    all += weight
    air[ways[at]!].forEach((value, part) => (sum[part]! += weight * value))
  })
  return sum.map((value) => value / all)
}

function photographed(photo: Photo, plan: Plan, { x, y, z }: Vector3) {
  const { up, right, ahead, lens } = plan
  const [a, b, c] = [
    x * right.x + y * up.x - z * ahead.x,
    x * right.y + y * up.y - z * ahead.y,
    x * right.z + y * up.z - z * ahead.z,
  ]
  if (c > -0.05) return null
  const u = (a / -c) * lens + 0.5
  const v = 0.5 - ((b / -c) * lens * photo.width) / photo.height
  const inside = clamp((Math.min(u, 1 - u, v, 1 - v) + 0.12) / 0.2)
  if (inside <= 0) return null
  const column = Math.min(photo.width - 1, Math.floor(mirrored(u) * photo.width))
  const row = Math.min(photo.height - 1, Math.floor(mirrored(v) * photo.height))
  const at = (row * photo.width + column) * 4
  const light = [0, 1, 2].map((part) => linear(photo.data[at + part]!))
  const hot = Math.max(...light) > 0.93 ? 2.2 : 1
  return { light: light.map((value) => value * hot), inside }
}

const toward = (row: number, column: number, into: Vector3) => {
  const el = ((row + 0.5) / down - 0.5) * Math.PI
  const az = ((column + 0.5) / across) * 2 * Math.PI - Math.PI
  return into.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el))
}

function lightAround(photo: Photo, plan: Plan): Float32Array {
  const data = new Float32Array(across * down * 4).fill(1)
  const at = new Vector3()
  const cells = Array.from({ length: across * down }, (_, cell) => {
    toward(Math.floor(cell / across), cell % across, at)
    return { guess: guessed(plan.air, at), seen: photographed(photo, plan, at), flat: Math.hypot(at.x, at.z), y: at.y }
  })
  let [shown, meant] = [1e-6, 1e-6]
  for (const { guess, seen, flat } of cells)
    if (seen !== null) {
      shown += seenBy(seen.light) * seen.inside * flat
      meant += seenBy(guess) * seen.inside * flat
    }
  const lights = cells.map(({ guess, seen }) => {
    const inside = seen?.inside ?? 0
    return guess.map((value, part) => value * (shown / meant) * (1 - inside) + (seen?.light[part] ?? 0) * inside)
  })
  const cell = ((2 * Math.PI) / across) * (Math.PI / down)
  const above = cells.reduce(
    (sum, { y, flat }, index) => sum + Math.max(0, y) * flat * cell * seenBy(lights[index]!),
    0,
  )
  const level = plan.sky / Math.max(1e-6, above / Math.PI)
  const cool = [plan.shade.cool ** -0.5, 1, plan.shade.cool ** 0.5]
  lights.forEach((light, index) => {
    const high = clamp(Math.asin(cells[index]!.y) / 0.12 + 0.5)
    const power = level * high + Math.max(level, belowLeast) * (1 - high)
    const grey = seenBy(light)
    light.forEach((value, part) => {
      data[index * 4 + part] = Math.max(1e-4, (grey + (value - grey) * keptColour) * cool[part]! * power)
    })
  })
  return data
}

export function airOf(photo: Photo, plan: Plan): Air {
  const data = lightAround(photo, plan)
  const weights = Float64Array.from({ length: across * down }, (_, at) => {
    const el = ((Math.floor(at / across) + 0.5) / down - 0.5) * Math.PI
    return seenBy([...data.subarray(at * 4, at * 4 + 3)]) * Math.cos(el)
  })
  const rows = Float64Array.from({ length: down }, (_, row) =>
    weights.subarray(row * across, (row + 1) * across).reduce((sum, value) => sum + value, 0),
  )
  const total = rows.reduce((sum, value) => sum + value, 0)
  const texture = new DataTexture(data, across, down, RGBAFormat, FloatType)
  texture.mapping = EquirectangularReflectionMapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  texture.wrapS = RepeatWrapping
  texture.needsUpdate = true
  return {
    texture,
    sample(u, v, direction, colour: Color) {
      let left = v * total
      let row = 0
      while (row < down - 1 && left > rows[row]!) left -= rows[row++]!
      let along = u * rows[row]!
      let column = 0
      while (column < across - 1 && along > weights[row * across + column]!) along -= weights[row * across + column++]!
      const cell = (row * across + column) * 4
      const el = ((row + fract(left / rows[row]!)) / down - 0.5) * Math.PI
      const az = ((column + fract(along / weights[cell / 4]!)) / across) * 2 * Math.PI - Math.PI
      direction.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el))
      const light = [data[cell]!, data[cell + 1]!, data[cell + 2]!] as const
      const grey = seenBy(light)
      colour.setRGB(light[0] / grey, light[1] / grey, light[2] / grey)
      return total * ((2 * Math.PI) / across) * (Math.PI / down)
    },
  }
}
