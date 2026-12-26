import {
  DataTexture,
  EquirectangularReflectionMapping,
  FloatType,
  LinearFilter,
  RepeatWrapping,
  RGBAFormat,
  Vector3,
} from "three"
import { clamp, fract, mix, radians } from "../pose/numbers.js"

type Card = {
  readonly az: number
  readonly el: number
  readonly wide: number
  readonly high: number
  readonly power: number
  readonly soft: number
}
type StudioPlan = {
  readonly zenith: number
  readonly horizon: number
  readonly ground: number
  readonly cards: readonly Card[]
}

export const skyShare = 0.52

export const whiteRoom: StudioPlan = {
  zenith: 0.62,
  horizon: 0.55,
  ground: 0.4,
  cards: [
    { az: 10, el: 78, wide: 80, high: 80, power: 2.1, soft: 0.4 },
    { az: -66, el: 14, wide: 26, high: 88, power: 2.4, soft: 0.25 },
    { az: 78, el: 14, wide: 18, high: 88, power: 1.7, soft: 0.25 },
    { az: 180, el: 18, wide: 50, high: 18, power: 1.1, soft: 0.3 },
  ],
}

const across = 512
const down = 256

export type Studio = {
  readonly texture: DataTexture
  readonly sample: (u: number, v: number, direction: Vector3) => number
}

export function aim(az: number, el: number, into = new Vector3()): Vector3 {
  return into.set(
    Math.sin(az * radians) * Math.cos(el * radians),
    Math.sin(el * radians),
    Math.cos(az * radians) * Math.cos(el * radians),
  )
}

const step = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from))
  return t * t * (3 - 2 * t)
}

function lamps(cards: readonly Card[]): (at: Vector3) => number {
  const hung = cards.map(({ az, el, wide, high, power, soft }) => {
    const out = aim(az, el)
    const side = new Vector3().crossVectors(new Vector3(0, 1, 0), out).normalize()
    const up = new Vector3().crossVectors(out, side)
    const reach = (degrees: number) => Math.tan((degrees * radians) / 2)
    return { out, side, up, wide: reach(wide), high: reach(high), power, soft }
  })
  return (at) => {
    let sum = 0
    for (const { out, side, up, wide, high, power, soft } of hung) {
      const facing = at.dot(out)
      if (facing <= 0.02) continue
      const u = Math.abs(at.dot(side) / facing / wide)
      const v = Math.abs(at.dot(up) / facing / high)
      sum += power * (1 - step(1 - soft, 1 + soft * 0.2, u)) * (1 - step(1 - soft, 1 + soft * 0.2, v))
    }
    return sum
  }
}

export function studioOf({ zenith, horizon, ground, cards }: StudioPlan): Studio {
  const data = new Float32Array(across * down * 4)
  const weights = new Float64Array(across * down)
  const rows = new Float64Array(down)
  const lit = lamps(cards)
  const at = new Vector3()
  let total = 0
  for (let row = 0; row < down; row++) {
    const el = ((row + 0.5) / down - 0.5) * Math.PI
    for (let column = 0; column < across; column++) {
      const az = ((column + 0.5) / across) * 2 * Math.PI - Math.PI
      at.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el))
      const sky = at.y > 0 ? mix(horizon, zenith, at.y ** 0.6) : mix(horizon, ground, step(0, 0.25, -at.y))
      const light = sky + lit(at)
      const cell = row * across + column
      data.fill(light, cell * 4, cell * 4 + 3)
      data[cell * 4 + 3] = 1
      weights[cell] = light * Math.cos(el)
      rows[row]! += weights[cell]!
    }
    total += rows[row]!
  }
  const texture = new DataTexture(data, across, down, RGBAFormat, FloatType)
  texture.mapping = EquirectangularReflectionMapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  texture.wrapS = RepeatWrapping
  texture.needsUpdate = true
  const cell = ((2 * Math.PI) / across) * (Math.PI / down)
  return {
    texture,
    sample(u, v, direction) {
      let left = v * total
      let row = 0
      while (row < down - 1 && left > rows[row]!) left -= rows[row++]!
      let along = u * rows[row]!
      let column = 0
      while (column < across - 1 && along > weights[row * across + column]!) along -= weights[row * across + column++]!
      const place = row * across + column
      const el = ((row + fract(left / rows[row]!)) / down - 0.5) * Math.PI
      const az = ((column + fract(along / weights[place]!)) / across) * 2 * Math.PI - Math.PI
      direction.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el))
      return total * cell
    },
  }
}
