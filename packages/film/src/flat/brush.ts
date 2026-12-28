import type { Matrix } from "./geometry.js"

export type Brush = OffscreenCanvasRenderingContext2D
export type Sheet = Pick<OffscreenCanvas, "width" | "height"> &
  CanvasImageSource & { getContext(kind: "2d"): Brush | null }

export type Tools = {
  readonly sheet: (width: number, height: number) => Sheet
  readonly path: (d?: string) => Path2D
}

export type Region = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type Layer = { readonly brush: Brush; readonly sheet: Sheet; readonly region: Region }

export const setMatrix = (brush: Brush, [a, b, c, d, e, f]: Matrix, { x, y }: Region) =>
  brush.setTransform(a, b, c, d, e - x, f - y)

const step = 128

export function sheets({ sheet }: Tools) {
  const spare: Sheet[] = []

  function take({ x, y, w, h }: Region): Layer {
    const [width, height] = [Math.ceil(w / step) * step, Math.ceil(h / step) * step]
    const at = spare.findIndex((each) => each.width === width && each.height === height)
    const found = at < 0 ? sheet(width, height) : spare.splice(at, 1)[0]!
    const brush = found.getContext("2d")
    if (brush === null) throw new Error("this browser gives no canvas")
    brush.setTransform(1, 0, 0, 1, 0, 0)
    brush.globalAlpha = 1
    brush.globalCompositeOperation = "source-over"
    brush.clearRect(0, 0, width, height)
    return { brush, sheet: found, region: { x, y, w, h } }
  }

  function give({ sheet: done }: Layer) {
    spare.push(done)
    if (spare.length > 12) spare.shift()
  }

  return { take, give }
}

export type Sheets = ReturnType<typeof sheets>

export function swap(onto: Layer, from: Layer) {
  const { brush, region } = onto
  const { x, y, w, h } = from.region
  brush.save()
  brush.setTransform(1, 0, 0, 1, 0, 0)
  brush.beginPath()
  brush.rect(x - region.x, y - region.y, w, h)
  brush.clip()
  brush.globalAlpha = 1
  brush.globalCompositeOperation = "copy"
  brush.drawImage(from.sheet, 0, 0, w, h, x - region.x, y - region.y, w, h)
  brush.restore()
}

export function lay(onto: Pick<Layer, "brush" | "region">, from: Layer, alpha = 1) {
  const { brush, region } = onto
  const { x, y, w, h } = from.region
  brush.save()
  brush.setTransform(1, 0, 0, 1, 0, 0)
  brush.globalAlpha = alpha
  brush.drawImage(from.sheet, 0, 0, w, h, x - region.x, y - region.y, w, h)
  brush.restore()
}
