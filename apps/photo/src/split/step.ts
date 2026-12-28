import { colourAt } from "./drawn.ts"
import { apart, type Bitmap, type Box, commonest, type Fill, type Rgb } from "./kinds.ts"

type Step = { readonly kind: "step"; readonly at: number; readonly left: Rgb; readonly right: Rgb }
export type Ground = Fill | Step

const outside = 2
const sameGround = 4
const mostApart = 70
const mostlyClear = 0.9
const edge = 2

export const groundAt = (ground: Ground, x: number, y: number, part: number): number =>
  ground.kind === "step" ? (x < ground.at ? ground.left : ground.right)[part]! : colourAt(ground, x, y, part)

export function stepIn({ rgb, width, height }: Bitmap, { x, y, w, h }: Box): Step | null {
  const [from, to] = [Math.max(0, Math.floor(x) - outside), Math.min(width, Math.ceil(x + w) + outside)]
  const rows = [Math.floor(y) - outside, Math.ceil(y + h) + outside - 1]
  if (to - from < 12 || rows[0]! < 0 || rows[1]! >= height) return null
  const cells = (column: number) => rows.map((row) => row * width + column)
  const all = Array.from({ length: to - from }, (_, at) => from + at)
  const left = commonest(rgb, all.slice(0, 5).flatMap(cells))
  const right = commonest(rgb, all.slice(-5).flatMap(cells))
  const far = apart(left, 0, right, 0)
  if (far <= sameGround || far > mostApart) return null
  const isOn = (column: number, side: Rgb) => cells(column).every((cell) => apart(rgb, cell * 3, side, 0) <= sameGround)
  const last = all.findLast((column) => isOn(column, left))
  const first = all.find((column) => isOn(column, right))
  if (last === undefined || first === undefined || first <= last || first - last > 2 * edge + 1) return null
  const clear = all.filter((column) => isOn(column, column <= last ? left : right))
  return clear.length < mostlyClear * all.length ? null : { kind: "step", at: last + 1, left, right }
}

export function withoutStep(picture: Bitmap, level: Bitmap, box: Box, { at, left, right }: Step): void {
  const { rgb, width, height } = picture
  const [from, to] = [Math.max(0, Math.floor(box.x) - outside), Math.min(width, Math.ceil(box.x + box.w) + outside)]
  const isLeftWide = at - from > to - at
  const [kept, other] = isLeftWide ? [left, right] : [right, left]
  const [start, end] = isLeftWide ? [at, to] : [from, at]
  const lines = [Math.max(0, Math.floor(box.y) - outside), Math.min(height, Math.ceil(box.y + box.h) + outside)]
  const columns = Array.from({ length: end - start }, (_, at) => start + at)
  const awayAt = (x: number, y: number) => apart(rgb, (y * width + x) * 3, other, 0)
  const rows = Array.from({ length: Math.max(0, lines[1]! - lines[0]!) }, (_, at) => lines[0]! + at)
  const inks = columns.map((x) => rows.reduce((most, y) => Math.max(most, awayAt(x, y)), 1))
  const near = Math.max(2, Math.round(box.h / 6))
  columns.forEach((x, at) => {
    const ink = Math.max(...inks.slice(Math.max(0, at - near), at + near + 1))
    for (const y of rows) {
      const cell = (y * width + x) * 3
      const ground = 1 - awayAt(x, y) / ink
      for (let part = 0; part < 3; part += 1)
        level.rgb[cell + part] = Math.min(
          255,
          Math.max(0, Math.round(rgb[cell + part]! + (kept[part]! - other[part]!) * ground)),
        )
    }
  })
}
