import { apart, type Bitmap, type Box, commonest, type Rgb } from "./kinds.ts"

export type Ink = {
  readonly box: Box
  readonly behind: Rgb
  readonly colour: Rgb
  readonly even: boolean
  readonly mask: Uint8Array
}

const least = 0.22
const faintest = 14
const evenShare = 0.8
const evenly = 10
const stranger = 0.4

const clipped = ({ x, y, w, h }: Box, { width, height }: Bitmap) => {
  const [left, top] = [Math.max(0, Math.floor(x)), Math.max(0, Math.floor(y))]
  return { left, top, wide: Math.min(width, Math.ceil(x + w)) - left, high: Math.min(height, Math.ceil(y + h)) - top }
}

function* rimOf(left: number, top: number, wide: number, high: number, width: number) {
  for (let x = 0; x < wide; x += 1) {
    yield top * width + left + x
    yield (top + high - 1) * width + left + x
  }
  for (let y = 0; y < high; y += 1) {
    yield (top + y) * width + left
    yield (top + y) * width + left + wide - 1
  }
}

function dropStrangers(mask: Uint8Array, wide: number, high: number) {
  const open: number[] = []
  const seen = new Uint8Array(mask.length)
  for (let edge = 0; edge < 2 * wide; edge += 1) {
    const first = edge < wide ? edge : (high - 1) * wide + edge - wide
    if (mask[first] === 0 || seen[first] === 1) continue
    const cells: number[] = []
    let [top, bottom] = [high, 0]
    open.push(first)
    seen[first] = 1
    for (let at = open.pop(); at !== undefined; at = open.pop()) {
      cells.push(at)
      const y = Math.floor(at / wide)
      const x = at - y * wide
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      for (const next of [x > 0 ? at - 1 : -1, x < wide - 1 ? at + 1 : -1, at - wide, at + wide])
        if (next >= 0 && next < mask.length && mask[next] === 1 && seen[next] === 0) {
          seen[next] = 1
          open.push(next)
        }
    }
    if (bottom - top + 1 < stranger * high) for (const at of cells) mask[at] = 0
  }
}

export function inkIn(picture: Bitmap, box: Box): Ink | null {
  const { rgb, width } = picture
  const { left, top, wide, high } = clipped(box, picture)
  if (wide < 2 || high < 3) return null
  const behind = commonest(rgb, rimOf(left, top, wide, high, width))
  const far = new Uint8Array(wide * high)
  let most = 0
  for (let y = 0; y < high; y += 1)
    for (let x = 0; x < wide; x += 1) {
      const value = apart(rgb, ((top + y) * width + left + x) * 3, behind, 0)
      far[y * wide + x] = value
      most = Math.max(most, value)
    }
  if (most < faintest) return null
  let [rim, same] = [0, 0]
  for (const cell of rimOf(left, top, wide, high, width)) {
    rim += 1
    if (apart(rgb, cell * 3, behind, 0) <= evenly) same += 1
  }
  const limit = Math.max(faintest / 2, most * least)
  const mask = Uint8Array.from(far, (value) => (value > limit ? 1 : 0))
  if (high >= 8) dropStrangers(mask, wide, high)
  let [x0, x1, y0, y1] = [wide, -1, high, -1]
  const strong: number[] = []
  for (let at = 0; at < mask.length; at += 1) {
    if (mask[at] === 0) continue
    const x = at % wide
    const y = (at - x) / wide
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
    if (far[at]! > most * 0.8) strong.push((top + y) * width + left + x)
  }
  if (x1 < 0) return null
  const own = new Uint8Array((x1 - x0 + 1) * (y1 - y0 + 1))
  for (let y = y0; y <= y1; y += 1) own.set(mask.subarray(y * wide + x0, y * wide + x1 + 1), (y - y0) * (x1 - x0 + 1))
  return {
    box: { x: left + x0, y: top + y0, w: x1 - x0 + 1, h: y1 - y0 + 1 },
    behind,
    colour: commonest(rgb, strong),
    even: same > evenShare * rim,
    mask: own,
  }
}

export type Gap = { readonly from: number; readonly to: number }

export function gapsIn({ mask, box }: Ink): Gap[] {
  const gaps: Gap[] = []
  let from = -1
  for (let x = 0; x < box.w; x += 1) {
    let any = false
    for (let y = 0; y < box.h && !any; y += 1) any = mask[y * box.w + x] === 1
    if (!any && from < 0) from = x
    if (any && from >= 0) {
      gaps.push({ from, to: x })
      from = -1
    }
  }
  return gaps
}
