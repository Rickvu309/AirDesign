import { inside } from "./drawn.ts"
import { apart, type Bitmap, type Box, commonest, type Plate, type Rgb } from "./kinds.ts"

export type Mark = {
  readonly box: Box
  readonly owner: number
  readonly cells: readonly number[]
  readonly line: Rgb | null
}

const seen = 9
const strong = 30
const near = 2
const least = 5
const thin = 3
const long = 20
const rim = 1.7
const mostlyRim = 0.85

export function owners({ width, height }: Bitmap, plates: readonly Plate[]): Uint16Array {
  const own = new Uint16Array(width * height)
  for (const [at, { box }] of plates.entries())
    for (let y = Math.max(0, Math.floor(box.y)); y < Math.min(height, box.y + box.h); y += 1)
      own.fill(at, y * width + Math.max(0, Math.floor(box.x)), y * width + Math.min(width, Math.ceil(box.x + box.w)))
  return own
}

function hush(odd: Uint8Array, width: number, { box, radius, edge }: Plate) {
  const thick = (edge?.thick ?? 0) + 1.5
  for (let y = Math.max(0, Math.floor(box.y) - 1); y <= box.y + box.h; y += 1)
    for (let x = Math.max(0, Math.floor(box.x) - 1); x <= Math.min(width - 1, box.x + box.w); x += 1) {
      const far = inside(box, radius, x + 0.5, y + 0.5)
      if (far > -1.5 && far < thick) odd[y * width + x] = 0
    }
}

function isRim(cells: readonly number[], width: number, plates: readonly Plate[]): boolean {
  return plates.some(({ box, radius, edge }) => {
    if (Math.max(...radius) === 0) return false
    const thick = (edge?.thick ?? 0) + rim
    const on = cells.filter((at) => {
      const far = inside(box, radius, (at % width) + 0.5, Math.floor(at / width) + 0.5)
      return far > -rim && far < thick
    })
    return on.length > mostlyRim * cells.length
  })
}

export function marksIn(bare: Bitmap, drawn: Bitmap, plates: readonly Plate[], own: Uint16Array): Mark[] {
  const { width, height } = bare
  const odd = new Uint8Array(width * height)
  for (let at = 0; at < odd.length; at += 1) {
    const far = apart(bare.rgb, at * 3, drawn.rgb, at * 3)
    odd[at] = far > strong ? 2 : far > seen ? 1 : 0
  }
  for (const plate of plates) if (plate.edge?.dashed) hush(odd, width, plate)
  const marks: Mark[] = []
  const open: number[] = []
  for (let first = 0; first < odd.length; first += 1) {
    if (odd[first] !== 2) continue
    const home = own[first]
    const cells: number[] = []
    let [left, right, top, bottom] = [width, 0, height, 0]
    open.push(first)
    odd[first] = 3
    for (let at = open.pop(); at !== undefined; at = open.pop()) {
      cells.push(at)
      const x = at % width
      const y = (at - x) / width
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      for (let row = Math.max(0, y - near); row <= Math.min(height - 1, y + near); row += 1)
        for (let column = Math.max(0, x - near); column <= Math.min(width - 1, x + near); column += 1) {
          const next = row * width + column
          if ((odd[next] !== 1 && odd[next] !== 2) || own[next] !== home) continue
          odd[next] = 3
          open.push(next)
        }
    }
    if (cells.length < least || isRim(cells, width, plates)) continue
    const box = { x: left, y: top, w: right - left + 1, h: bottom - top + 1 }
    const straight =
      Math.min(box.w, box.h) <= thin && Math.max(box.w, box.h) >= long && cells.length > 0.8 * box.w * box.h
    marks.push({ box, owner: home!, cells, line: straight ? commonest(bare.rgb, cells) : null })
  }
  return marks
}
