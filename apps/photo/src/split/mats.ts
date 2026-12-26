import { colourAt, draw } from "./drawn.ts"
import { apart, type Bitmap, type Box, type Fill, type Plate } from "./kinds.ts"
import { settled } from "./settle.ts"

const thickEdge = 3
const sameMost = 3
const worst = 40
const clearly = 0.8
const margin = 16

function isMatted({ rgb, width, height }: Bitmap, { box, radius, edge }: Plate, under: Fill): boolean {
  if (edge === null || edge.dashed || edge.thick < thickEdge || Math.min(...radius) <= 1.25 * edge.thick) return false
  const deep = Math.floor(edge.thick / 3)
  const corners = [box.x + deep, box.x + box.w - 1 - deep].flatMap((x) =>
    [box.y + deep, box.y + box.h - 1 - deep].map((y) => [x, y] as const),
  )
  const seen = corners.filter(([x, y]) => x >= 0 && y >= 0 && x < width && y < height)
  return (
    seen.length > 1 &&
    seen.every(([x, y]) => {
      const at = (Math.round(y) * width + Math.round(x)) * 3
      const behind = [0, 1, 2].map((part) => colourAt(under, x, y, part))
      return apart(rgb, at, edge.rgb, 0) <= sameMost && apart(rgb, at, behind, 0) > sameMost
    })
  )
}

function isCloser(picture: Bitmap, both: Bitmap, single: Bitmap, { x, y, w, h }: Box): boolean {
  let [own, other] = [0, 0]
  for (let row = y; row < y + h; row += 1)
    for (let column = x; column < x + w; column += 1) {
      const at = (row * picture.width + column) * 3
      if (apart(both.rgb, at, single.rgb, at) === 0) continue
      own += Math.min(worst, apart(picture.rgb, at, both.rgb, at))
      other += Math.min(worst, apart(picture.rgb, at, single.rgb, at))
    }
  return own < clearly * other
}

type Canvas = { readonly picture: Bitmap; readonly under: Bitmap; readonly paper: Bitmap }
type Single = { readonly guess: Plate; readonly inner: Plate; readonly plate: Plate | null; readonly under: Fill }

function around({ x, y, w, h }: Box, by: number, { width, height }: Bitmap): Box {
  const [left, top] = [Math.max(0, Math.floor(x) - by), Math.max(0, Math.floor(y) - by)]
  const [right, low] = [Math.min(width, Math.ceil(x + w) + by), Math.min(height, Math.ceil(y + h) + by)]
  return { x: left, y: top, w: right - left, h: low - top }
}

export function matsOn(canvas: Canvas): (single: Single) => Plate[] | null {
  const { picture, under: ground } = canvas
  const spares: Bitmap[] = []
  const spare = (at: number) => (spares[at] ??= { ...picture, rgb: new Uint8Array(picture.rgb.length) })
  const drawnOn = (sheet: Bitmap, plates: readonly Plate[], near: Box) => {
    for (let row = near.y; row < near.y + near.h; row += 1) {
      const from = (row * picture.width + near.x) * 3
      sheet.rgb.set(ground.rgb.subarray(from, from + near.w * 3), from)
    }
    for (const plate of plates) draw(sheet, plate, near)
    return sheet
  }
  return ({ guess, inner, plate, under }) => {
    if (guess.edge === null || !isMatted(picture, guess, under)) return null
    const mat: Plate = { ...guess, radius: [0, 0, 0, 0], fill: { kind: "flat", rgb: guess.edge.rgb }, edge: null }
    const near = around(guess.box, margin, picture)
    const card = settled({ ...canvas, under: drawnOn(spare(0), [mat], near) }, inner)
    if (card === null) return null
    const [both, alone] = [drawnOn(spare(0), [mat, card], near), drawnOn(spare(1), plate === null ? [] : [plate], near)]
    return isCloser(picture, both, alone, around(guess.box, 1, picture)) ? [mat, card] : null
  }
}
