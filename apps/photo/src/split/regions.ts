import { apart, type Bitmap, type Box } from "./kinds.ts"

export type Region = Box & { readonly label: number; readonly count: number; readonly first: number }
export type Regions = { readonly labels: Int32Array; readonly all: readonly Region[] }

const leastCells = 60
const leastSide = 7
const quietShare = 0.25
const noisy = 5
const clean = 2

function evenness({ rgb, width, height }: Bitmap): number {
  let [same, count] = [0, 0]
  for (let at = 0; at < width * height - 1; at += 7) {
    count += 1
    if (apart(rgb, at * 3, rgb, at * 3 + 3) === 0) same += 1
  }
  return same / count
}

export function regionsIn(picture: Bitmap): Regions {
  const { rgb, width, height } = picture
  const alike = evenness(picture) < quietShare ? noisy : clean
  const labels = new Int32Array(width * height)
  const open = new Int32Array(width * height)
  const all: Region[] = []
  let label = 0
  for (let first = 0; first < labels.length; first += 1) {
    if (labels[first] !== 0) continue
    label += 1
    labels[first] = label
    open[0] = first
    let [head, tail] = [0, 1]
    let [left, right, top, bottom] = [width, 0, height, 0]
    while (head < tail) {
      const at = open[head]!
      head += 1
      const x = at % width
      const y = (at - x) / width
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      if (y > bottom) bottom = y
      const visit = (next: number) => {
        if (labels[next] !== 0 || apart(rgb, at * 3, rgb, next * 3) > alike) return
        labels[next] = label
        open[tail] = next
        tail += 1
      }
      if (x > 0) visit(at - 1)
      if (x < width - 1) visit(at + 1)
      if (y > 0) visit(at - width)
      if (y < height - 1) visit(at + width)
    }
    const [w, h] = [right - left + 1, bottom - top + 1]
    if (tail >= leastCells && w >= leastSide && h >= leastSide)
      all.push({ x: left, y: top, w, h, label, count: tail, first })
  }
  return { labels, all }
}

export function outlineOf(labels: Int32Array, width: number, { x, y, w, h, label }: Region): Uint8Array {
  const [wide, high] = [w + 2, h + 2]
  const grid = new Uint8Array(wide * high)
  for (let row = 0; row < h; row += 1)
    for (let column = 0; column < w; column += 1)
      if (labels[(y + row) * width + x + column] === label) grid[(row + 1) * wide + column + 1] = 1
  const open = new Int32Array(grid.length)
  let tail = 1
  grid[0] = 2
  for (let head = 0; head < tail; head += 1) {
    const at = open[head]!
    const column = at % wide
    const visit = (next: number, inside: boolean) => {
      if (!inside || grid[next] !== 0) return
      grid[next] = 2
      open[tail] = next
      tail += 1
    }
    visit(at - 1, column > 0)
    visit(at + 1, column < wide - 1)
    visit(at - wide, at >= wide)
    visit(at + wide, at < grid.length - wide)
  }
  const out = new Uint8Array(w * h)
  for (let row = 0; row < h; row += 1)
    for (let column = 0; column < w; column += 1)
      out[row * w + column] = grid[(row + 1) * wide + column + 1] === 2 ? 0 : 1
  return out
}
