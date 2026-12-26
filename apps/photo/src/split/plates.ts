import { wholeBehind } from "./behind.ts"
import { beyondEdge, type Fitted } from "./beyond.ts"
import { colourAt, draw, inside } from "./drawn.ts"
import { apart, type Bitmap, type Box, commonest, type Fill, type Plate, type Rgb } from "./kinds.ts"
import { outlineOf, type Region, type Regions, regionsIn } from "./regions.ts"
import { aroundOf } from "./rims.ts"
import { settled } from "./settle.ts"

const plainMost = 3
const slopeMost = 3.5
const emptiest = 0.1
const mostBad = 0.03
const small = 36
const thickEdge = 3
const cornerShare = 1 - Math.PI / 4

function shapeOf(picture: Bitmap, { labels, all }: Regions, region: Region): Fitted | null {
  const { x, y, w, h, count } = region
  if (count < emptiest * w * h) return null
  const smaller = new Set(all.filter((each) => each.w * each.h < w * h).map((each) => each.label))
  const outline = outlineOf(labels, picture.width, region)
  const missing = (column: number, row: number) =>
    outline[row * w + column] === 0 && !smaller.has(labels[(y + row) * picture.width + x + column]!)
  const whole = beyondEdge(picture, region, missing)
  if (whole !== null) return whole
  const [halfW, halfH] = [w >> 1, h >> 1]
  const corner = (right: boolean, low: boolean) => {
    let lost = 0
    const most = Math.min(halfW, halfH)
    for (let row = 0; row < most; row += 1) {
      let own = 0
      while (own < most && missing(right ? w - 1 - own : own, low ? h - 1 - row : row)) own += 1
      if (own === 0) break
      lost += own
    }
    const radius = Math.sqrt(lost / cornerShare)
    return radius < 1.2 ? 0 : Math.min(radius + 0.4, Math.min(w, h) / 2)
  }
  const corners = [corner(false, false), corner(true, false), corner(true, true), corner(false, true)] as const
  const badWith = (sizes: Plate["radius"]) => {
    let bad = 0
    for (let row = 0; row < h; row += 1)
      for (let column = 0; column < w; column += 1) {
        const far = inside({ x: 0, y: 0, w, h }, sizes, column + 0.5, row + 0.5)
        if ((far > 0.8 && missing(column, row)) || (far < -0.8 && outline[row * w + column] !== 0)) bad += 1
      }
    return bad
  }
  const half = Math.min(w, h) / 2
  const round = [half, half, half, half] as const
  const most = mostBad * w * h + 2
  const radius = [corners, round].find((sizes) => badWith(sizes) <= most)
  if (radius === undefined) return null
  const mean = radius.reduce((sum, each) => sum + each, 0) / 4
  const even = radius.every((each) => Math.abs(each - mean) < Math.max(1.5, mean * 0.25))
  if (!even && Math.min(w, h) < small) return null
  return { box: { x, y, w, h }, radius: even ? [mean, mean, mean, mean] : radius }
}

export function fillOf({ rgb, width }: Bitmap, labels: Int32Array, { x, y, w, h, label, count }: Region): Fill | null {
  const step = Math.max(1, Math.floor(Math.sqrt(count / 3000)))
  const cells: number[] = []
  for (let row = y; row < y + h; row += step)
    for (let column = x; column < x + w; column += step)
      if (labels[row * width + column] === label) cells.push(row * width + column)
  const flat = commonest(rgb, cells)
  const off = cells.reduce((sum, cell) => sum + (apart(rgb, cell * 3, flat, 0) > plainMost ? 1 : 0), 0)
  if (off < 0.04 * cells.length) return { kind: "flat", rgb: flat }
  const sums = { n: 0, x: 0, y: 0, xx: 0, xy: 0, yy: 0 }
  const by = [0, 1, 2].map(() => ({ c: 0, cx: 0, cy: 0 }))
  for (const cell of cells) {
    const column = (cell % width) - x
    const row = Math.floor(cell / width) - y
    sums.n += 1
    sums.x += column
    sums.y += row
    sums.xx += column * column
    sums.xy += column * row
    sums.yy += row * row
    by.forEach((each, part) => {
      const value = rgb[cell * 3 + part]!
      each.c += value
      each.cx += value * column
      each.cy += value * row
    })
  }
  const { n } = sums
  const [sxx, sxy, syy] = [
    sums.xx - (sums.x * sums.x) / n,
    sums.xy - (sums.x * sums.y) / n,
    sums.yy - (sums.y * sums.y) / n,
  ]
  const whole = sxx * syy - sxy * sxy
  if (whole < 1e-6) return null
  const lines = by.map(({ c, cx, cy }) => {
    const [sx, sy] = [cx - (c * sums.x) / n, cy - (c * sums.y) / n]
    const across = (sx * syy - sy * sxy) / whole
    const down = (sy * sxx - sx * sxy) / whole
    return { at: (c - across * sums.x - down * sums.y) / n - across * x - down * y, across, down }
  })
  const three = (name: "at" | "across" | "down") => lines.map((line) => line[name]) as unknown as Rgb
  const fill: Fill = { kind: "slope", at: three("at"), across: three("across"), down: three("down") }
  let wrong = 0
  for (const cell of cells)
    for (let part = 0; part < 3; part += 1)
      wrong += (rgb[cell * 3 + part]! - colourAt(fill, cell % width, Math.floor(cell / width), part)) ** 2
  return Math.sqrt(wrong / cells.length / 3) < slopeMost ? fill : null
}

const holds = (outer: Box, inner: Box) =>
  inner.x >= outer.x - 1 &&
  inner.y >= outer.y - 1 &&
  inner.x + inner.w <= outer.x + outer.w + 1 &&
  inner.y + inner.h <= outer.y + outer.h + 1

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
      return apart(rgb, at, edge.rgb, 0) <= plainMost && apart(rgb, at, behind, 0) > plainMost
    })
  )
}

export function platesIn(picture: Bitmap): { readonly plates: Plate[]; readonly drawn: Bitmap } {
  const regions = wholeBehind(picture, regionsIn(picture))
  const plates: Plate[] = []
  const large = regions.all.toSorted((a, b) => b.w * b.h - a.w * a.h)
  const ground = commonest(picture.rgb, rimCells(picture))
  const page = { x: 0, y: 0, w: picture.width, h: picture.height }
  const canvas = { ...picture, rgb: new Uint8Array(picture.rgb.length) }
  plates.push({ box: page, radius: [0, 0, 0, 0], fill: { kind: "flat", rgb: ground }, edge: null, shade: null })
  draw(canvas, plates[0]!)
  const paper = { ...picture, rgb: new Uint8Array(picture.rgb.length) }
  for (const region of large) {
    const fitted = shapeOf(picture, regions, region)
    if (fitted === null) continue
    const fill = fillOf(picture, regions.labels, region)
    if (fill === null) continue
    const { box, radius } = fitted
    if (box.w >= page.w - 1 && box.h >= page.h - 1) {
      if (plates.length > 1) continue
      plates[0] = { ...plates[0]!, fill }
      draw(canvas, plates[0])
      continue
    }
    const under = plates.findLast((plate) => holds(plate.box, region))!.fill
    const own = [0, 1, 2].map((part) => colourAt(fill, box.x + box.w / 2, box.y + box.h / 2, part)) as unknown as Rgb
    const { edge, shade, grown } = aroundOf(picture, box, own, under)
    const [top, right, bottom, left] = grown
    const guess: Plate = {
      box: { x: box.x - left, y: box.y - top, w: box.w + left + right, h: box.h + top + bottom },
      radius: radius.map((each) => (each === 0 ? 0 : each + (edge?.thick ?? 0))) as unknown as Plate["radius"],
      fill,
      edge,
      shade,
    }
    const tries = isMatted(picture, guess, under)
      ? [
          { ...guess, radius: [0, 0, 0, 0] as const, fill: { kind: "flat", rgb: edge!.rgb } as const, edge: null },
          { box, radius, fill, edge: null, shade: null },
        ]
      : [guess]
    for (const each of tries) {
      const plate = settled({ picture, under: canvas, paper }, each)
      if (plate === null) continue
      draw(canvas, plate)
      plates.push(plate)
    }
  }
  return { plates, drawn: canvas }
}

function* rimCells({ width, height }: Bitmap) {
  for (let x = 0; x < width; x += 1) {
    yield x
    yield (height - 1) * width + x
  }
  for (let y = 0; y < height; y += 1) {
    yield y * width
    yield y * width + width - 1
  }
}
