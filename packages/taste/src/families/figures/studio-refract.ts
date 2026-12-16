import { counts } from "../../tree/index.js"
import { pixel } from "./studio-depth.js"

const bend = counts({
  bendRatio: 0.5,
  reach: 3,
  full: 0.5,
  ribLoss: 0.4,
  spread: 0.3,
  smear: 0.8,
  taps: 7,
  least: 1e-6,
})
const slot = counts({
  at: 0,
  glass: 1,
  red: 2,
  green: 3,
  blue: 4,
  passed: 5,
  tint: 6,
  shiftX: 7,
  shiftY: 8,
  spread: 9,
  stride: 10,
})

type Paint = (rgb: Float64Array, output: Uint8ClampedArray, at: number) => void
type Glass = { readonly color: readonly number[]; readonly tint: readonly number[]; readonly darkest: number }

export function refraction(width: number, height: number) {
  const under = new Float32Array(width * height * pixel.rgb)
  const solid = new Uint8Array(width * height)
  const waiting: number[] = []
  const sheens = new Map<number, unknown>()
  const keep = (i: number, behind: Float64Array) => {
    solid[i] = 1
    for (let j = 0; j < pixel.rgb; j++) under[i * pixel.rgb + j] = behind[j]!
  }
  const copy = (i: number, ref: number) => {
    if (!solid[ref]) return
    solid[i] = 1
    for (let j = 0; j < pixel.rgb; j++) under[i * pixel.rgb + j] = under[ref * pixel.rgb + j]!
  }
  const defer = (
    i: number,
    glass: number,
    reflection: Float64Array,
    passed: number,
    tintDepth: number,
    tilt: readonly [number, number],
    distance: number,
    rib: number,
    extra: unknown,
  ) => {
    const reach = rib * bend.reach
    const shift = Math.min(reach, Math.max(0, distance * bend.bendRatio))
    const lean = Math.min(1, Math.hypot(tilt[0], tilt[1]) / bend.full)
    const scale = lean > bend.least ? (shift * lean) / Math.hypot(tilt[0], tilt[1]) : 0
    const spread = rib * bend.spread + shift * (1 - lean) * bend.smear
    waiting.push(
      i,
      glass,
      reflection[0]!,
      reflection[1]!,
      reflection[2]!,
      passed * (1 - bend.ribLoss * lean),
      tintDepth,
      tilt[0] * scale,
      tilt[1] * scale,
      spread,
    )
    if (extra !== undefined) sheens.set(i, extra)
  }
  const finish = (
    output: Uint8ClampedArray,
    glassOf: (glass: number) => Glass,
    paint: Paint,
    onGlass: (extra: unknown, i: number, glass: number, output: Uint8ClampedArray, cover: number) => void,
  ) => {
    const mixed = new Float64Array(pixel.rgb),
      seen = new Float64Array(pixel.rgb),
      bare = new Uint8ClampedArray(pixel.channels),
      full = new Uint8ClampedArray(pixel.channels)
    for (let k = 0; k < waiting.length; k += slot.stride) {
      const i = waiting[k + slot.at]!,
        glass = waiting[k + slot.glass]!
      const col = i % width,
        row = Math.floor(i / width)
      const moveX = waiting[k + slot.shiftX]!,
        moveY = waiting[k + slot.shiftY]!
      const spread = waiting[k + slot.spread]!
      seen.fill(0)
      let hits = 0
      for (let t = 0; t < bend.taps; t++) {
        const along = (t / (bend.taps - 1) - 1 / 2) * 2 * spread
        const fromX = Math.round(col + moveX + along),
          fromY = Math.round(row + moveY)
        const j = Math.min(width - 1, Math.max(0, fromX)) + Math.min(height - 1, Math.max(0, fromY)) * width
        if (!solid[j]) continue
        hits++
        for (let c = 0; c < pixel.rgb; c++) seen[c] = seen[c]! + under[j * pixel.rgb + c]!
      }
      const { color, tint, darkest } = glassOf(glass)
      const passed = waiting[k + slot.passed]!,
        tintDepth = waiting[k + slot.tint]!
      const covered = hits / bend.taps
      const at = i * pixel.channels
      for (let c = 0; c < pixel.rgb; c++) {
        const reflection = waiting[k + slot.red + c]!
        mixed[c] = reflection + (hits ? passed * (1 - tintDepth * (1 - color[c]!)) * (seen[c]! / hits) : 0)
      }
      paint(mixed, full, 0)
      for (let c = 0; c < pixel.rgb; c++) mixed[c] = waiting[k + slot.red + c]!
      paint(mixed, bare, 0)
      const glint = Math.max(bare[0]!, bare[1]!, bare[2]!) / pixel.max
      const transmitted = Math.min(passed * (1 - glint / 2), 1 - glint)
      const cover = 1 - transmitted * darkest
      const alpha = covered + (1 - covered) * cover
      for (let c = 0; c < pixel.rgb; c++) {
        const clear = (bare[c]! + transmitted * (tint[c]! - darkest) * pixel.max) / cover
        output[at + c] = (covered * full[c]! + (1 - covered) * cover * clear) / alpha
      }
      output[at + pixel.alpha] = Math.round(pixel.max * alpha)
      if (sheens.has(i)) onGlass(sheens.get(i), i, glass, output, alpha)
    }
  }
  return { keep, copy, defer, finish }
}
