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
  const row = (y: number) => {
    for (let x = 0, i = y * width; x < width; x++, i++) {
      if (x + 1 < width && differ(i, i + 1)) seam[i] = seam[i + 1] = 1
      if (y + 1 < height && differ(i, i + width)) seam[i] = seam[i + width] = 1
    }
  }
  for (let y = 0; y < height; y++) row(y)
  return seam
}

export function antialias(pass: Pass, seam: Uint8Array, image: Raster, sweepAt: (shift: Shift) => Pass): Raster {
  const { width, height, ids, front, normals, glassNormals } = pass
  const count = width * height
  const base = image.pixels
  const sum = new Float32Array(count * pixel.channels)
  const glassy = front.length > 0
  const spots: number[] = [],
    starts = new Int32Array(height + 1)
  for (let i = 0; i < count; i++) if (seam[i]) spots.push(i)
  for (let y = 0, k = 0; y <= height; y++) {
    while (k < spots.length && spots[k]! < y * width) k++
    starts[y] = k
  }
  const row = (sub: Pass, y: number) => {
    for (let k = starts[y]!; k < starts[y + 1]!; k++) {
      const i = spots[k]!,
        x = i - y * width
      const id = sub.ids[i]!,
        glass = glassy ? sub.front[i]! : 0
      const p = i * pixel.rgb
      const n0 = sub.normals[p]!,
        n1 = sub.normals[p + 1]!,
        n2 = sub.normals[p + 2]!
      const g0 = glass ? sub.glassNormals[p]! : 0,
        g1 = glass ? sub.glassNormals[p + 1]! : 0,
        g2 = glass ? sub.glassNormals[p + 2]! : 0
      let best = i,
        score = -Infinity
      for (let dy = -1; dy <= 1; dy++) {
        if (y + dy < 0 || y + dy >= height) continue
        for (let dx = -1; dx <= 1; dx++) {
          if (x + dx < 0 || x + dx >= width) continue
          const j = i + dy * width + dx
          if (id !== ids[j] || (glassy && glass !== front[j])) continue
          const q = j * pixel.rgb
          const solid = id ? n0 * normals[q]! + n1 * normals[q + 1]! + n2 * normals[q + 2]! : 1
          const facing = glass
            ? Math.min(solid, g0 * glassNormals[q]! + g1 * glassNormals[q + 1]! + g2 * glassNormals[q + 2]!)
            : solid
          const fit = facing - (dx * dx + dy * dy) * Number.EPSILON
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
  for (const shift of shifts) {
    const sub = sweepAt(shift)
    for (let y = 0; y < height; y++) row(sub, y)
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
