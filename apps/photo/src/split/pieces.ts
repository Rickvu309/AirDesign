import { apart, type Bitmap, type Box, commonest, type Rgb } from "./kinds.ts"
import type { Mark } from "./marks.ts"

export type Piece = {
  readonly box: Box
  readonly rgba: Uint8Array
  readonly colour: Rgb | null
  readonly text?: string
  readonly unsure?: boolean
  readonly mark: Mark
  readonly kind: "icon" | "photo" | "line" | "words"
}

const closest = 4
const small = 72
const mostly = 0.5
const strayed = 26
const full = 0.85
const photoSide = 40
const faint = 3
const plainly = 30
const rim = 1
const visible = 9

const apartBy = (a: Box, b: Box) => Math.max(a.x - b.x - b.w, b.x - a.x - a.w, a.y - b.y - b.h, b.y - a.y - a.h)

export const around = (a: Box, b: Box): Box => {
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)]
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }
}

const lapping = (a: Box, b: Box) => {
  const wide = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const high = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return Math.min(wide, high) > 0 && wide * high >= mostly * Math.min(a.w * a.h, b.w * b.h)
}

type Group = { readonly mark: Mark; readonly parts: readonly Box[] }

function belong(a: Group, b: Group): boolean {
  const away = apartBy(a.mark.box, b.mark.box)
  if (away > closest) return false
  const both = around(a.mark.box, b.mark.box)
  if (Math.max(both.w, both.h) <= small) return true
  return away < 0 && a.parts.some((part) => b.parts.some((other) => lapping(part, other)))
}

export function joined(marks: readonly Mark[]): Mark[] {
  const open = marks.map((mark): Group => ({ mark, parts: [mark.box] }))
  const done: Mark[] = []
  while (open.length > 0) {
    let own = open.pop()!
    if (own.mark.line !== null) {
      done.push(own.mark)
      continue
    }
    for (let at = open.length - 1; at >= 0; at -= 1) {
      const other = open[at]!
      if (other.mark.line !== null || other.mark.owner !== own.mark.owner || !belong(own, other)) continue
      const box = around(own.mark.box, other.mark.box)
      own = {
        mark: { ...own.mark, box, cells: [...own.mark.cells, ...other.mark.cells] },
        parts: [...own.parts, ...other.parts],
      }
      open.splice(at, 1)
      at = open.length
    }
    done.push(own.mark)
  }
  return done
}

function share(rgb: Uint8Array, at: number, behind: Uint8Array, colour: ArrayLike<number>, ct: number) {
  let [long, sum, off] = [0, 0, 0]
  for (let part = 0; part < 3; part += 1) {
    const way = colour[ct + part]! - behind[at + part]!
    long += way * way
    sum += way * (rgb[at + part]! - behind[at + part]!)
  }
  const own = long === 0 ? 1 : Math.min(1, Math.max(0, sum / long))
  for (let part = 0; part < 3; part += 1)
    off = Math.max(
      off,
      Math.abs(rgb[at + part]! - behind[at + part]! - own * (colour[ct + part]! - behind[at + part]!)),
    )
  return { own, off }
}

export function pieceOf(bare: Bitmap, drawn: Bitmap, own: Uint16Array, mark: Mark): Piece {
  const { width, height, rgb } = bare
  const [x, y] = [Math.max(0, mark.box.x - rim), Math.max(0, mark.box.y - rim)]
  const box = {
    x,
    y,
    w: Math.min(width, mark.box.x + mark.box.w + rim) - x,
    h: Math.min(height, mark.box.y + mark.box.h + rim) - y,
  }
  const dense = mark.cells.length / (mark.box.w * mark.box.h)
  if (dense > full && Math.min(box.w, box.h) >= photoSide) {
    const { box: whole } = mark
    const rgba = new Uint8Array(whole.w * whole.h * 4).fill(255)
    for (let row = 0; row < whole.h; row += 1)
      for (let column = 0; column < whole.w; column += 1) {
        const from = ((whole.y + row) * width + whole.x + column) * 3
        rgba.set(rgb.subarray(from, from + 3), (row * whole.w + column) * 4)
      }
    return { box: whole, rgba, colour: null, kind: "photo", mark }
  }
  const most = mark.cells.reduce((far, cell) => Math.max(far, apart(rgb, cell * 3, drawn.rgb, cell * 3)), 0)
  const strong = mark.cells.filter((cell) => apart(rgb, cell * 3, drawn.rgb, cell * 3) > 0.8 * most)
  const colour = mark.line ?? commonest(rgb, strong)
  const isOne = (cells: readonly number[]) =>
    cells.filter((cell) => share(rgb, cell * 3, drawn.rgb, colour, 0).off > strayed).length < 0.03 * cells.length + 1
  const single =
    isOne(mark.cells) && isOne(mark.cells.filter((cell) => apart(rgb, cell * 3, drawn.rgb, cell * 3) > plainly))
  const rgba = new Uint8Array(box.w * box.h * 4)
  for (let row = 0; row < box.h; row += 1)
    for (let column = 0; column < box.w; column += 1) {
      const cell = (box.y + row) * width + box.x + column
      const at = cell * 3
      const far = apart(rgb, at, drawn.rgb, at)
      if (far <= faint || own[cell] !== mark.owner) continue
      const out = (row * box.w + column) * 4
      if (single) {
        rgba.set(colour, out)
        rgba[out + 3] = Math.round(share(rgb, at, drawn.rgb, colour, 0).own * 255)
        continue
      }
      let [best, by] = [at, far]
      for (let up = Math.max(0, box.y + row - 1); up <= Math.min(height - 1, box.y + row + 1); up += 1)
        for (let left = Math.max(0, box.x + column - 1); left <= Math.min(width - 1, box.x + column + 1); left += 1) {
          const next = (up * width + left) * 3
          const value = apart(rgb, next, drawn.rgb, next)
          if (value > by * 1.15 && share(rgb, at, drawn.rgb, rgb, next).off < 10) [best, by] = [next, value]
        }
      const edge = best !== at
      rgba.set(rgb.subarray(best, best + 3), out)
      rgba[out + 3] = edge ? Math.round(share(rgb, at, drawn.rgb, rgb, best).own * 255) : 255
    }
  return { box, rgba, colour: single ? colour : null, kind: mark.line === null ? "icon" : "line", mark }
}

const nearby = 3

function closeUp({ rgb, width, height }: Bitmap, { x, y, w, h }: Box, scale: number): Bitmap {
  const out = new Uint8Array(w * h * scale * scale * 3)
  for (let row = 0; row < h * scale; row += 1)
    for (let column = 0; column < w * scale; column += 1) {
      const [left, top] = [x + Math.floor(column / scale), y + Math.floor(row / scale)]
      if (left >= width || top >= height) continue
      const from = (top * width + left) * 3
      out.set(rgb.subarray(from, from + 3), (row * w * scale + column) * 3)
    }
  return { rgb: out, width: w * scale, height: h * scale }
}

export function crisp(
  piece: Piece,
  scale: number,
  full: Bitmap,
  { picture, bare, ground, own }: Record<"picture" | "bare" | "ground", Bitmap> & { readonly own: Uint16Array },
): Pick<Piece, "box" | "rgba"> {
  const { mark } = piece
  const words = piece.kind === "words"
  const source = words ? picture : bare
  const { width, height } = bare
  const [x, y] = [Math.max(0, mark.box.x - nearby), Math.max(0, mark.box.y - nearby)]
  const [right, bottom] = [mark.box.x + mark.box.w + nearby, mark.box.y + mark.box.h + nearby]
  const part = { x, y, w: Math.min(width, right) - x, h: Math.min(height, bottom) - y }
  const [front, back] = [closeUp(source, part, scale), closeUp(words ? bare : ground, part, scale)]
  const near = new Uint8Array(part.w * part.h)
  for (const cell of mark.cells) {
    const [column, row] = [(cell % width) - x, Math.floor(cell / width) - y]
    for (let up = Math.max(0, row - 1); up <= Math.min(part.h - 1, row + 1); up += 1)
      for (let left = Math.max(0, column - 1); left <= Math.min(part.w - 1, column + 1); left += 1)
        near[up * part.w + left] = 1
  }
  const owned = new Uint16Array(front.width * front.height)
  const cells: number[] = []
  const box = { left: front.width, right: 0, top: front.height, bottom: 0 }
  for (let row = 0; row < front.height; row += 1)
    for (let column = 0; column < front.width; column += 1) {
      const small = Math.floor(row / scale) * part.w + Math.floor(column / scale)
      const cell = (y + Math.floor(row / scale)) * width + x + Math.floor(column / scale)
      const at = row * front.width + column
      const from = ((y * scale + row) * full.width + x * scale + column) * 3
      if (apart(picture.rgb, cell * 3, source.rgb, cell * 3) === 0)
        front.rgb.set(full.rgb.subarray(from, from + 3), at * 3)
      const mine = near[small] === 1 && (words || own[cell] === mark.owner)
      owned[at] = mine ? 1 : 0
      if (!mine || apart(front.rgb, at * 3, back.rgb, at * 3) <= visible) continue
      cells.push(at)
      box.left = Math.min(box.left, column)
      box.right = Math.max(box.right, column)
      box.top = Math.min(box.top, row)
      box.bottom = Math.max(box.bottom, row)
    }
  if (cells.length === 0) return enlarged(piece, scale)
  const tight = { x: box.left, y: box.top, w: box.right - box.left + 1, h: box.bottom - box.top + 1 }
  const made = pieceOf(front, back, owned, { box: tight, owner: 1, cells, line: mark.line })
  return { box: { ...made.box, x: made.box.x + x * scale, y: made.box.y + y * scale }, rgba: made.rgba }
}

function enlarged({ box, rgba }: Piece, scale: number): Pick<Piece, "box" | "rgba"> {
  const [w, h] = [box.w * scale, box.h * scale]
  const out = new Uint8Array(w * h * 4)
  for (let row = 0; row < h; row += 1)
    for (let column = 0; column < w; column += 1) {
      const from = (Math.floor(row / scale) * box.w + Math.floor(column / scale)) * 4
      out.set(rgba.subarray(from, from + 4), (row * w + column) * 4)
    }
  return { box: { x: box.x * scale, y: box.y * scale, w, h }, rgba: out }
}

export function lay(on: Bitmap, { box, rgba }: Piece) {
  for (let row = 0; row < box.h; row += 1)
    for (let column = 0; column < box.w; column += 1) {
      const from = (row * box.w + column) * 4
      const at = ((box.y + row) * on.width + box.x + column) * 3
      const own = rgba[from + 3]! / 255
      for (let part = 0; part < 3; part += 1)
        on.rgb[at + part] = Math.round(on.rgb[at + part]! * (1 - own) + rgba[from + part]! * own)
    }
}
