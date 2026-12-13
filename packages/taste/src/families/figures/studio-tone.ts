import { counts } from "../../tree/index.js"
import { pixel } from "./studio-depth.js"

const encode = counts({ knee: 0.0031308, linear: 12.92, scale: 1.055, black: 0.055, gamma: 2.4, entries: 16384 })
const neutral = counts({ toe: 0.036, shoulder: 0.76, desaturate: 0.15 })

export const srgb = (linear: number) =>
  linear <= encode.knee ? linear * encode.linear : encode.scale * linear ** (encode.gamma ** -1) - encode.black

const curve = Uint8ClampedArray.from({ length: encode.entries + 1 }, (_, i) => pixel.max * srgb(i / encode.entries))

export function display(rgb: Float64Array, output: Uint8ClampedArray, at: number) {
  const low = Math.min(rgb[0]!, rgb[1]!, rgb[2]!)
  const offset = low < 2 * neutral.toe ? (low / 2) ** 2 * neutral.toe ** -1 : neutral.toe
  const peak = Math.max(rgb[0]!, rgb[1]!, rgb[2]!) - offset
  let scale = 1,
    white = 0
  if (peak > neutral.shoulder) {
    const room = 1 - neutral.shoulder
    const compressed = 1 - room * room * (peak - neutral.shoulder + room) ** -1
    const chroma = (1 + (peak - compressed) * neutral.desaturate) ** -1
    scale = (compressed * chroma) / peak
    white = compressed * (1 - chroma)
  }
  for (let j = 0; j < pixel.rgb; j++) {
    const value = (rgb[j]! - offset) * scale + white
    output[at + j] = curve[Math.round(Math.max(0, value) * encode.entries)]!
  }
}
