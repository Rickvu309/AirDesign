import type { Picture } from "./screens"

export type PaintedPoint = {
  readonly x: number
  readonly y: number
  readonly r: number
  readonly g: number
  readonly b: number
}

const context = (picture: Picture) =>
  picture.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

export function pixelsOf(picture: Picture): Uint8ClampedArray {
  return context(picture).getImageData(0, 0, picture.width, picture.height).data
}

export function paintedPoints(
  picture: Picture,
  count: number,
  painted: (pixels: Uint8ClampedArray, at: number) => boolean = () => true,
): readonly PaintedPoint[] {
  const { width, height } = picture
  const pixels = pixelsOf(picture)
  const gap = Math.sqrt((width * height) / count)
  const found: PaintedPoint[] = []
  for (let row = 0, y = gap / 2; y < height; y += gap, row += 1)
    for (let x = row % 2 === 0 ? gap / 2 : gap; x < width; x += gap) {
      const at = (Math.floor(y) * width + Math.floor(x)) * 4
      if (!painted(pixels, at)) continue
      const [r = 0, g = 0, b = 0] = [pixels[at], pixels[at + 1], pixels[at + 2]]
      found.push({ x: x / width, y: y / height, r: r / 255, g: g / 255, b: b / 255 })
    }
  return found
}
