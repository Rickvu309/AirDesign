import {
  Color,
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
  readonly color?: string
}
export type StudioPlan = {
  readonly zenith: number
  readonly horizon: number
  readonly ground: number
  readonly colors?: { readonly zenith: string; readonly horizon: string; readonly ground: string }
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
  readonly sample: (u: number, v: number, direction: Vector3, color?: Color) => number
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

const colorOf = (written = "white") => new Color(written).toArray()

function lamps(cards: readonly Card[]): (at: Vector3, part: number) => number {
  const hung = cards.map(({ az, el, wide, high, power, soft, color }) => {
    const out = aim(az, el)
    const side = new Vector3().crossVectors(new Vector3(0, 1, 0), out).normalize()
    const up = new Vector3().crossVectors(out, side)
    const reach = (degrees: number) => Math.tan((degrees * radians) / 2)
    return {
      out,
      side,
      up,
      wide: reach(wide),
      high: reach(high),
      soft,
      powers: colorOf(color).map((part) => part * power),
    }
  })
  return (at, part) => {
    let sum = 0
    for (const { out, side, up, wide, high, powers, soft } of hung) {
      const facing = at.dot(out)
      if (facing <= 0.02) continue
      const u = Math.abs(at.dot(side) / facing / wide)
      const v = Math.abs(at.dot(up) / facing / high)
      sum += powers[part]! * (1 - step(1 - soft, 1 + soft * 0.2, u)) * (1 - step(1 - soft, 1 + soft * 0.2, v))
    }
    return sum
  }
}

const brightness = ([red, green, blue]: readonly number[]) =>
  red === green && green === blue ? red! : 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!

export function studioOf({ zenith, horizon, ground, cards, colors }: StudioPlan): Studio {
  const [high, middle, low] = [colorOf(colors?.zenith), colorOf(colors?.horizon), colorOf(colors?.ground)]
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
      const cell = row * across + column
      const light = high.map((_, part) => {
        const sky =
          at.y > 0
            ? mix(horizon * middle[part]!, zenith * high[part]!, at.y ** 0.6)
            : mix(horizon * middle[part]!, ground * low[part]!, step(0, 0.25, -at.y))
        return sky + lit(at, part)
      })
      data.set([...light, 1], cell * 4)
      weights[cell] = brightness(light) * Math.cos(el)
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
    sample(u, v, direction, color) {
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
      if (color !== undefined) {
        color.fromArray(data, place * 4)
        color.multiplyScalar(1 / Math.max(1e-6, brightness(color.toArray())))
      }
      return total * cell
    },
  }
}
