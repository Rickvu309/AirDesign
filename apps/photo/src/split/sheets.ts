import type { Box } from "./kinds.ts"
import type { Layer, PictureLayer } from "./layers.ts"

export type Sheet = { readonly rgba: Uint8Array; readonly width: number; readonly height: number }
export type Cutting = { readonly sheet: number; readonly crop: Box }
export type Cuttings = { readonly sheets: readonly Sheet[]; readonly of: ReadonlyMap<PictureLayer, Cutting> }

const gutter = 2
const narrowest = 512
const longest = 4_096

type Spot = { readonly layer: PictureLayer; readonly sheet: number; readonly x: number; readonly y: number }

export function sheetsOf(layers: readonly Layer[]): Cuttings {
  const pictures = layers.filter((layer) => layer.kind === "picture")
  const open = pictures.toSorted((a, b) => b.box.h - a.box.h || b.box.w - a.box.w)
  const area = open.reduce((sum, { box }) => sum + (box.w + gutter) * (box.h + gutter), 0)
  const widest = Math.max(narrowest, Math.ceil(Math.sqrt(area)), ...open.map(({ box }) => box.w))
  const width = Math.min(longest, widest)
  const spots: Spot[] = []
  const heights: number[] = []
  let [x, y, row] = [0, 0, 0]
  for (const layer of open) {
    const { w, h } = layer.box
    if (x > 0 && x + w > width) [x, y, row] = [0, y + row + gutter, 0]
    if (heights.length === 0 || y + h > longest) {
      heights.push(0)
      ;[x, y, row] = [0, 0, 0]
    }
    spots.push({ layer, sheet: heights.length - 1, x, y })
    row = Math.max(row, h)
    heights[heights.length - 1] = y + row
    x += w + gutter
  }
  const sheets = heights.map((height): Sheet => ({ rgba: new Uint8Array(width * height * 4), width, height }))
  const of = new Map(
    spots.map(({ layer, sheet, x: left, y: top }) => {
      const { rgba, height } = sheets[sheet]!
      const { w, h } = layer.box
      for (let line = 0; line < h; line += 1)
        rgba.set(layer.rgba.subarray(line * w * 4, (line + 1) * w * 4), ((top + line) * width + left) * 4)
      return [layer, { sheet, crop: { x: left / width, y: top / height, w: w / width, h: h / height } }]
    }),
  )
  return { sheets, of }
}
