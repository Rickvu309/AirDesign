import { DataTexture, FloatType, LinearFilter, RGBAFormat } from "three"
import type { Form } from "./body.js"
import { cells } from "./distance.js"
import { blurred } from "./spread.js"

const narrow = { from: 4, to: 22 }
const coarse = 8
const rounds = 26
const wide = cells / coarse

const linear = (share: number) => (share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4)

export type Walls = { readonly texture: DataTexture; readonly follow: (picture: Pick<ImageData, "data">) => void }

export function sidesOf(inside: Float32Array, form: Form): Walls {
  const deepest = inside.reduce((most, far) => Math.max(most, far), 0)
  const band = form === "soft" ? { from: deepest * 0.2, to: deepest * 0.55 } : narrow
  const least = Math.min(band.from, deepest * 0.4)
  const near = [...inside.keys()].filter((at) => inside[at]! > least && inside[at]! < band.to)
  const cellOf = (at: number) => Math.floor(at / cells / coarse) * wide + Math.floor((at % cells) / coarse)
  const spread = (value: (at: number) => number) => {
    const sums = new Float64Array(wide * wide)
    for (const at of near) sums[cellOf(at)]! += value(at)
    return blurred(sums, wide, rounds)
  }
  const shares = spread(() => 1)
  const colours = new Float32Array(wide * wide * 4).fill(1)
  const texture = new DataTexture(colours, wide, wide, RGBAFormat, FloatType)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  return {
    texture,
    follow({ data }) {
      for (const side of [0, 1, 2]) {
        const sums = spread((at) => data[at * 4 + side]! / 255)
        for (let cell = 0; cell < sums.length; cell++)
          colours[cell * 4 + side] = shares[cell]! > 0 ? linear(sums[cell]! / shares[cell]!) : 0
      }
      texture.needsUpdate = true
    },
  }
}
