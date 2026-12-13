import { counts } from "../../tree/index.js"
import { type Pass, pixel } from "./studio-depth.js"
import type { Raster } from "./studio-png.js"

const rook = counts({ samples: 5, turn: 2, middle: 2, crease: 0.96 })

type Shift = readonly [number, number]

const shifts: readonly Shift[] = Array.from({ length: rook.samples }, (_, i): Shift => {
  const row = (((rook.turn * (i - rook.middle)) % rook.samples) + rook.samples + rook.middle) % rook.samples
  return [(i - rook.middle) / rook.samples, (row - rook.middle) / rook.samples]
}).filter((_, i) => i !== rook.middle)

const facing = (a: Pass, i: number, b: Pass, j: number) => {
  const p = i * pixel.rgb,
    q = j * pixel.rgb
  return a.normals[p]! * b.normals[q]! + a.normals[p + 1]! * b.normals[q + 1]! + a.normals[p + 2]! * b.normals[q + 2]!
}

const same = (a: Pass, i: number, b: Pass, j: number) =>
  a.ids[i] === b.ids[j] && (!a.front.length || a.front[i] === b.front[j])

export function edges(pass: Pass) {
  const { width, height, ids } = pass
  const seam = new Uint8Array(width * height)
  const differ = (i: number, j: number) => !same(pass, i, pass, j) || (ids[i] && facing(pass, i, pass, j) < rook.crease)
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
  const taken = new Uint8Array(count)
  for (const shift of shifts) {
    const sub = sweepAt(shift)
    for (let y = 0, i = 0; y < height; y++)
      for (let x = 0; x < width; x++, i++) {
        if (!seam[i] && same(sub, i, pass, i)) continue
        let best = i,
          score = -Infinity
        for (let dy = -1; dy <= 1; dy++) {
          if (y + dy < 0 || y + dy >= height) continue
          for (let dx = -1; dx <= 1; dx++) {
            if (x + dx < 0 || x + dx >= width) continue
            const j = i + dy * width + dx
            if (!same(sub, i, pass, j)) continue
            const fit = (sub.ids[i] ? facing(sub, i, pass, j) : 0) - (dx * dx + dy * dy) * Number.EPSILON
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
        taken[i] = taken[i]! + 1
      }
  }
  const out = new Uint8ClampedArray(base)
  for (let i = 0; i < count; i++) {
    if (!taken[i]) continue
    const at = i * pixel.channels
    const own = rook.samples - taken[i]!,
      alpha = base[at + pixel.alpha]!
    const total = sum[at + pixel.alpha]! + own * alpha
    for (let c = 0; c < pixel.rgb; c++)
      out[at + c] = total > 0 ? (sum[at + c]! + own * alpha * base[at + c]!) / total : 0
    out[at + pixel.alpha] = total / rook.samples
  }
  return { width, height, pixels: out }
}

const level = counts({ grid: 2, smooth: 0.9995 })

export function sparse(
  pass: Pass,
  seam: Uint8Array,
  textured: (id: number) => boolean,
  draw: (only: Uint8Array) => Raster,
): Raster {
  const { width, height, ids, front } = pass
  const count = width * height
  const first = new Uint8Array(count)
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i++)
      first[i] =
        seam[i] || (x % level.grid === 0 && y % level.grid === 0) || textured(ids[i]!) || (front.length && front[i])
          ? 1
          : 0
  const { pixels } = draw(first)
  const rest = new Uint8Array(count)
  const blend = (i: number, a: number, b: number, c: number, d: number) => {
    for (const j of [a, b, c, d])
      if (j < 0 || j >= count || !same(pass, i, pass, j) || facing(pass, i, pass, j) < level.smooth) return false
    for (let k = 0; k < pixel.channels; k++) {
      const at = i * pixel.channels + k
      pixels[at] =
        (pixels[a * pixel.channels + k]! +
          pixels[b * pixel.channels + k]! +
          pixels[c * pixel.channels + k]! +
          pixels[d * pixel.channels + k]!) /
        level.grid ** 2
    }
    return true
  }
  let left = 0
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i++) {
      if (first[i] || !ids[i]) continue
      const odd = [x % level.grid, y % level.grid]
      const across = odd[0] && x + 1 < width,
        down = odd[1] && y + 1 < height
      const done =
        across && down
          ? blend(i, i - width - 1, i - width + 1, i + width - 1, i + width + 1)
          : across && !odd[1]
            ? blend(i, i - 1, i + 1, i - 1, i + 1)
            : down && !odd[0]
              ? blend(i, i - width, i + width, i - width, i + width)
              : false
      if (!done) {
        rest[i] = 1
        left++
      }
    }
  if (!left) return { width, height, pixels }
  const second = draw(rest).pixels
  for (let i = 0; i < count; i++)
    if (rest[i]) pixels.set(second.subarray(i * pixel.channels, (i + 1) * pixel.channels), i * pixel.channels)
  return { width, height, pixels }
}
