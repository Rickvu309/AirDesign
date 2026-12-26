import type { Tensor } from "onnxruntime-node"

import type { Runs } from "../models.ts"

type Vector = readonly [number, number, number]
type Kind = "other" | "ground" | "water" | "table" | "sky" | "alive"
type Hit = { readonly far: number; readonly kind: Kind }

export type Street = {
  readonly tilt?: number
  readonly floor?: Kind
  readonly walls?: number
  readonly sun?: Vector
  readonly sure?: boolean
  readonly crowd?: boolean
}

export const lens = 0.82
export const [streetWide, streetHigh] = [960, 640]
const kinds: readonly Kind[] = ["other", "ground", "water", "table", "sky", "alive"]
const eye = 1.5
const roofs = 7
const heaven = 200
const bins = 162
const golden = (1 + Math.sqrt(5)) / 2
const patch = 14

const sunAt = (at: number): Vector => {
  const y = (at + 0.5) / bins
  const turn = (2 * Math.PI * at) / golden
  return [Math.sqrt(1 - y * y) * Math.cos(turn), y, Math.sqrt(1 - y * y) * Math.sin(turn)]
}

export function streetSeen({
  tilt = 0.09,
  floor = "ground",
  walls = 5,
  sun = [0.5, 0.6, 0.62],
  sure = true,
  crowd = false,
}: Street = {}) {
  const up: Vector = [0, Math.cos(tilt), Math.sin(tilt)]
  const wayTo = (across: number, down: number): readonly [number, number] => [
    (across - 0.5) / lens,
    ((0.5 - down) * (streetHigh / streetWide)) / lens,
  ]
  const hit = (across: number, down: number): Hit => {
    const [x, y] = wayTo(across, down)
    const rise = y * up[1] - up[2]
    const ground = rise < 0 ? -eye / rise : Number.POSITIVE_INFINITY
    const wall = walls / Math.max(1e-6, Math.abs(x))
    if (wall < ground && wall * rise < roofs)
      return { far: wall, kind: crowd && x < 0 && wall < 14 ? "alive" : "other" }
    return ground < heaven ? { far: ground, kind: floor } : { far: heaven, kind: "sky" }
  }
  const mapOf = ({ dims }: Tensor, value: (across: number, down: number) => number) => {
    const [high, wide] = [dims.at(-2)!, dims.at(-1)!]
    return Float32Array.from({ length: wide * high }, (_, at) =>
      value(((at % wide) + 0.5) / wide, (Math.floor(at / wide) + 0.5) / high),
    )
  }
  let mirrored = true
  let patches = { wide: 0, high: 0 }
  const asked: string[] = []
  const runs: Runs = async (model, feeds) => {
    asked.push(model)
    const [picture] = Object.values(feeds) as [Tensor]
    if (model === "depth") return [mapOf(picture, (across, down) => hit(across, down).far)]
    if (model === "features") {
      patches = { wide: picture.dims.at(-1)! / patch, high: picture.dims.at(-2)! / patch }
      return [0, 1, 2].map(() => new Float32Array(patches.wide * patches.high * 384))
    }
    if (model === "kind")
      return [
        Float32Array.from({ length: patches.wide * patches.high * kinds.length }, (_, at) => {
          const own = Math.floor(at / kinds.length)
          const across = ((own % patches.wide) + 0.5) / patches.wide
          const down = (Math.floor(own / patches.wide) + 0.5) / patches.high
          return hit(across, down).kind === kinds[at % kinds.length] ? 1 : 0
        }),
      ]
    if (model === "sun") {
      mirrored = !mirrored
      const side = mirrored ? -1 : 1
      const near = (at: number) =>
        sunAt(at).reduce((sum, value, axis) => sum + value * sun[axis]! * (axis === 0 ? side : 1), 0)
      const scores = Array.from({ length: bins }, (_, at) => (sure ? 60 * near(at) : 0))
      return [Float32Array.from([...scores, Math.log(sure ? 4 : 0.2), ...Array.from({ length: 21 }, () => 0)])]
    }
    const upward = (down: number, axis: 0 | 1) => (axis === 0 ? 0 : -(up[1] + wayTo(0.5, down)[1] * up[2]))
    const sideways = (across: number) => wayTo(across, 0.5)[0] * up[2]
    const long = (across: number, down: number) => Math.hypot(sideways(across), upward(down, 1))
    const field = [
      ...mapOf(picture, (across, down) => sideways(across) / long(across, down)),
      ...mapOf(picture, (across, down) => upward(down, 1) / long(across, down)),
    ]
    const rise = mapOf(picture, (across, down) => {
      const [x, y] = wayTo(across, down)
      return Math.asin((y * up[1] - up[2]) / Math.hypot(x, y, 1))
    })
    const ones = mapOf(picture, () => 1)
    return [Float32Array.from(field), ones, rise, ones]
  }
  return { runs, asked, hit }
}
