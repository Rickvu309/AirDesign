import { Tensor } from "onnxruntime-node"

import type { Runs } from "../models.ts"
import { resample, shrinkOrGrow } from "../resample.ts"
import type { Picture } from "../erase.ts"
import { cameraOf, type Camera } from "./camera.ts"
import { finer } from "./edges.ts"
import { type Grid, stretched } from "./grid.ts"
import { kindsOf, type Kinds } from "./kinds.ts"
import { cellsOf, type Light, lightOf, raysOf } from "./light.ts"

export type Reading = Grid & {
  readonly camera: Camera
  readonly depth: Float32Array
  readonly kinds: Kinds
  readonly light: Light
  readonly rgb: Float32Array
  readonly fine: Float32Array
}

const readingSide = 384
const cameraShort = 320
const cameraStep = 32
const depthSide = 504
const lightSide = 392
const kindSide = 616
const patch = 14
const seenWidth = 384
const layers = 3
const blurred = 0.88
const middle = [123.675, 116.28, 103.53] as const
const spread = [58.395, 57.12, 57.375] as const

const longestTo = ({ width, height }: Picture, side: number, step: number): Grid => {
  const scale = side / Math.max(width, height) / step
  return { wide: Math.round(width * scale) * step, high: Math.round(height * scale) * step }
}

const sizedTo = ({ rgb, width, height }: Picture, { wide, high }: Grid): Float32Array =>
  resample(rgb, { width, height, channels: 3 }, shrinkOrGrow(width, wide), shrinkOrGrow(height, high), Float32Array)

const planar = (rgb: Float32Array, scaled: (value: number, channel: number) => number): Float32Array => {
  const each = rgb.length / 3
  return new Float32Array(rgb.length).map((_, at) => {
    const channel = Math.floor(at / each)
    return scaled(rgb[(at % each) * 3 + channel]!, channel)
  })
}

const depthFeed = (rgb: Float32Array, { wide, high }: Grid) => ({
  pixel_values: new Tensor(
    "float32",
    planar(rgb, (value, channel) => (value - middle[channel]!) / spread[channel]!),
    [1, 1, 3, high, wide],
  ),
})

async function cameraIn(picture: Picture, size: Grid, runs: Runs): Promise<Camera> {
  const scale = cameraShort / Math.min(picture.width, picture.height) / cameraStep
  const held = (side: number) => Math.max(1, Math.round(side * scale)) * cameraStep
  const asked = { wide: held(picture.width), high: held(picture.height) }
  const image = new Tensor(
    "float32",
    planar(sizedTo(picture, asked), (value) => value / 255),
    [1, 3, asked.high, asked.wide],
  )
  const [up, upSure, rise, riseSure] = await runs("geocalib", { image }, [
    "up_field",
    "up_confidence",
    "latitude_field",
    "latitude_confidence",
  ])
  const each = asked.wide * asked.high
  const fitted = (values: Float32Array, from = 0) =>
    stretched((column, row) => values[from + row * asked.wide + column]!, asked, size)
  return cameraOf({
    ...size,
    up: Float32Array.from([...fitted(up!), ...fitted(up!, each)]),
    upSure: fitted(upSure!),
    rise: fitted(rise!),
    riseSure: fitted(riseSure!),
  })
}

async function depthIn(picture: Picture, size: Grid, runs: Runs): Promise<Float32Array> {
  const asked = longestTo(picture, depthSide, patch)
  const [depth] = await runs("depth", depthFeed(sizedTo(picture, asked), asked), ["predicted_depth"])
  return stretched((column, row) => depth![row * asked.wide + column]!, asked, size)
}

async function seenIn(rgb: Float32Array, size: Grid, runs: Runs): Promise<Float32Array> {
  const patches = (size.wide * size.high) / patch / patch
  const found = await runs("features", depthFeed(rgb, size))
  const out = new Float32Array(patches * layers * seenWidth)
  for (const [layer, values] of found.entries()) {
    const own = values.subarray(values.length - patches * seenWidth)
    for (let at = 0; at < patches; at += 1)
      out.set(own.subarray(at * seenWidth, (at + 1) * seenWidth), (at * layers + layer) * seenWidth)
  }
  return out
}

async function kindsIn(picture: Picture, size: Grid, runs: Runs): Promise<Kinds> {
  const asked = longestTo(picture, kindSide, patch)
  const seen = await seenIn(sizedTo(picture, asked), asked, runs)
  const wide = layers * seenWidth
  const [shares] = await runs("kind", { seen: new Tensor("float32", seen, [seen.length / wide, wide]) })
  return kindsOf(shares!, { wide: asked.wide / patch, high: asked.high / patch }, size)
}

function pooled(seen: Float32Array, from: Grid, to: Grid): Float32Array {
  const each = layers * seenWidth
  const out = new Float32Array(to.wide * to.high * each)
  const part = (at: number, size: number, cells: number) =>
    [Math.floor((at * size) / cells), Math.ceil(((at + 1) * size) / cells)] as const
  for (let row = 0; row < to.high; row += 1)
    for (let column = 0; column < to.wide; column += 1) {
      const [top, bottom] = part(row, from.high, to.high)
      const [left, right] = part(column, from.wide, to.wide)
      const share = 1 / ((bottom - top) * (right - left))
      const into = (row * to.wide + column) * each
      for (let y = top; y < bottom; y += 1)
        for (let x = left; x < right; x += 1)
          for (let at = 0; at < each; at += 1) out[into + at]! += seen[(y * from.wide + x) * each + at]! * share
    }
  return out
}

function flipped(rgb: Float32Array, { wide }: Grid): Float32Array {
  return rgb.map((_, at) => {
    const pixel = Math.floor(at / 3)
    const column = pixel % wide
    return rgb[(pixel - column + wide - 1 - column) * 3 + (at % 3)]!
  })
}

async function lightIn(picture: Picture, camera: Camera, size: Grid, runs: Runs): Promise<Light> {
  const asked = longestTo(picture, lightSide, patch)
  const less = {
    wide: Math.max(1, Math.trunc(asked.wide * blurred)),
    high: Math.max(1, Math.trunc(asked.high * blurred)),
  }
  const calm = resample(
    sizedTo(picture, less),
    { width: less.wide, height: less.high, channels: 3 },
    shrinkOrGrow(less.wide, asked.wide),
    shrinkOrGrow(less.high, asked.high),
    Float32Array,
  )
  const patches = { wide: asked.wide / patch, high: asked.high / patch }
  const cells = cellsOf(asked)
  const count = cells.wide * cells.high
  const looked = async (rgb: Float32Array, turned: boolean) => {
    const seen = pooled(await seenIn(rgb, asked, runs), patches, cells)
    const [light] = await runs("sun", {
      seen: new Tensor("float32", seen, [1, count, layers * seenWidth]),
      rays: new Tensor("float32", raysOf(size, camera, turned), [1, count, 5]),
    })
    return light!
  }
  return lightOf(await looked(calm, false), await looked(flipped(calm, asked), true))
}

export async function readingOf(picture: Picture, runs: Runs): Promise<Reading> {
  const size = longestTo(picture, readingSide, 1)
  const camera = await cameraIn(picture, size, runs)
  return {
    ...size,
    camera,
    depth: await depthIn(picture, size, runs),
    kinds: await kindsIn(picture, size, runs),
    light: await lightIn(picture, camera, size, runs),
    rgb: sizedTo(picture, size),
    fine: sizedTo(picture, { wide: size.wide * finer, high: size.high * finer }),
  }
}
