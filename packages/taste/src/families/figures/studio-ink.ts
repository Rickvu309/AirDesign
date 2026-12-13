import { pixel } from "./studio-depth.js"
import type { Studio } from "./studio-scene.js"

type Mark = { coverage: number; ink: number } | undefined
type Lit = (
  id: number,
  nx: number,
  ny: number,
  nz: number,
  wx: number,
  wy: number,
  wz: number,
  ao: number,
  open: number,
  part?: number,
) => number
type Glass = { width: number; height: number; scale: number; glassDepth: Float32Array; glassNormals: Float32Array }

export function inkLayer(
  scene: Studio,
  { width, height, scale, glassDepth, glassNormals }: Glass,
  lit: Lit,
  body: Float64Array,
  shine: Float64Array,
  display: (rgb: Float64Array, output: Uint8ClampedArray, at: number) => void,
) {
  if (!scene.prints.size) return undefined
  const inked = new Uint8Array(width * height)
  const under = new Float64Array(2 * pixel.rgb)
  const toned = new Uint8ClampedArray(pixel.channels)
  const glassAt = (i: number, k: number) => glassNormals[i * pixel.rgb + k]!
  return {
    marks(i: number, id: number, glass: number, wx: number, wy: number, wz: number, n: readonly number[]) {
      const mark: Mark = id ? scene.prints.get(id)?.(wx, wy, wz, scale, n[0]!, n[1]!, n[2]!) : undefined
      const sheen: Mark = glass
        ? scene.prints.get(glass)?.(wx, wy, glassDepth[i]!, scale, glassAt(i, 0), glassAt(i, 1), glassAt(i, 2))
        : undefined
      if (mark || sheen) inked[i] = 1
      return { mark, sheen }
    },
    free: (i: number, ref: number) => !inked[i] && !inked[ref],
    over(mark: Mark, id: number, n: readonly number[], wx: number, wy: number, wz: number, ao: number, open: number) {
      if (!mark) return
      for (let j = 0; j < pixel.rgb; j++) {
        under[j] = body[j]!
        under[j + pixel.rgb] = shine[j]!
      }
      lit(id, n[0]!, n[1]!, n[2]!, wx, wy, wz, ao, open, mark.ink)
      for (let j = 0; j < pixel.rgb; j++) {
        body[j] = under[j]! + (body[j]! - under[j]!) * mark.coverage
        shine[j] = under[j + pixel.rgb]! + (shine[j]! - under[j + pixel.rgb]!) * mark.coverage
      }
    },
    onGlass(sheen: Mark, i: number, glass: number, wx: number, wy: number, output: Uint8ClampedArray, cover: number) {
      if (!sheen) return
      lit(glass, glassAt(i, 0), glassAt(i, 1), glassAt(i, 2), wx, wy, glassDepth[i]!, 1, 1, sheen.ink)
      const seen = cover + sheen.coverage * (1 - cover)
      for (let j = 0; j < pixel.rgb; j++) under[j] = body[j]! + shine[j]!
      display(under, toned, 0)
      for (let j = 0; j < pixel.rgb; j++)
        output[i * pixel.channels + j] =
          (toned[j]! * sheen.coverage + output[i * pixel.channels + j]! * cover * (1 - sheen.coverage)) / seen
      output[i * pixel.channels + pixel.alpha] = Math.round(pixel.max * seen)
    },
  }
}
