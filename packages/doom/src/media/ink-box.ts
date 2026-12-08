import type { PixelSize } from "./media-bytes.js"

export type InkBox = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const seen = 8
const fewestDrawn = 512
const mostDrawn = 2048

export function inkBox(pixels: ArrayLike<number>, width: number, height: number, channels: number): InkBox | null {
  let left = width
  let right = -1
  let top = height
  let bottom = -1
  for (let y = 0; y < height; y += 1) {
    const row = y * width * channels + channels - 1
    for (let x = 0; x < width; x += 1) {
      if ((pixels[row + x * channels] ?? 0) < seen) continue
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      bottom = y
    }
  }
  return right < 0 ? null : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 }
}

export function inkDrawSize(size: PixelSize): PixelSize {
  const long = Math.max(size.width, size.height)
  const scale = Math.min(mostDrawn, Math.max(fewestDrawn, long)) / long
  return { width: Math.max(1, Math.round(size.width * scale)), height: Math.max(1, Math.round(size.height * scale)) }
}
