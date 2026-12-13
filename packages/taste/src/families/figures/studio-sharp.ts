import { counts } from "../../tree/index.js"
import { type Pass, pixel } from "./studio-depth.js"
import type { Raster } from "./studio-png.js"

const rook = counts({ samples: 5, turn: 2, middle: 2, crease: 0.96 })

type Shift = readonly [number, number]

const shifts: readonly Shift[] = Array.from({ length: rook.samples }, (_, i): Shift => {
  const row = (((rook.turn * (i - rook.middle)) % rook.samples) + rook.samples + rook.middle) % rook.samples
  return [(i - rook.middle) / rook.samples, (row - rook.middle) / rook.samples]
}).filter((_, i) => i !== rook.middle)

const dot = (a: Float32Array, i: number, b: Float32Array, j: number) => {
  const p = i * pixel.rgb,
    q = j * pixel.rgb
  return a[p]! * b[q]! + a[p + 1]! * b[q + 1]! + a[p + 2]! * b[q + 2]!
}

const facing = (a: Pass, i: number, b: Pass, j: number) => {
  const solid = a.ids[i] ? dot(a.normals, i, b.normals, j) : 1
  return a.front[i] ? Math.min(solid, dot(a.glassNormals, i, b.glassNormals, j)) : solid
}

const same = (a: Pass, i: number, b: Pass, j: number) =>
  a.ids[i] === b.ids[j] && (!a.front.length || a.front[i] === b.front[j])

export function edges(pass: Pass) {
  const { width, height } = pass
  const seam = new Uint8Array(width * height)
  const differ = (i: number, j: number) => !same(pass, i, pass, j) || facing(pass, i, pass, j) < rook.crease
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i++) {
      if (x + 1 < width && differ(i, i + 1)) seam[i] = seam[i + 1] = 1
      if (y + 1 < height && differ(i, i + width)) seam[i] = seam[i + width] = 1
    }
  return seam
}

export function antialias(pass: Pass, seam: Uint8Array, image: Raster, sweepAt: (shift: Shift) => Pass): Raster {
  const { width, height } = pass
  const count = width * height
  const base = image.pixels
  const sum = new Float32Array(count * pixel.channels)
  for (const shift of shifts) {
    const sub = sweepAt(shift)
    for (let y = 0, i = 0; y < height; y++)
      for (let x = 0; x < width; x++, i++) {
        if (!seam[i]) continue
        let best = i,
          score = -Infinity
        for (let dy = -1; dy <= 1; dy++) {
          if (y + dy < 0 || y + dy >= height) continue
          for (let dx = -1; dx <= 1; dx++) {
            if (x + dx < 0 || x + dx >= width) continue
            const j = i + dy * width + dx
            if (!same(sub, i, pass, j)) continue
            const fit = facing(sub, i, pass, j) - (dx * dx + dy * dy) * Number.EPSILON
            if (fit > score) {
              score = fit
              best = j
            }
          }
        }
        const from = best * pixel.channels,
          at = i * pixel.channels,
          alpha = base[from + pixel.alpha]!
        for (let c = 0; c < pixel.rgb; c++) sum[at + c] = sum[at + c]! + base[from + c]! * alpha
        sum[at + pixel.alpha] = sum[at + pixel.alpha]! + alpha
      }
  }
  const out = new Uint8ClampedArray(base)
  for (let i = 0; i < count; i++) {
    if (!seam[i]) continue
    const at = i * pixel.channels
    const alpha = base[at + pixel.alpha]!
    const total = sum[at + pixel.alpha]! + alpha
    for (let c = 0; c < pixel.rgb; c++) out[at + c] = total > 0 ? (sum[at + c]! + alpha * base[at + c]!) / total : 0
    out[at + pixel.alpha] = total / rook.samples
  }
  return { width, height, pixels: out }
}
