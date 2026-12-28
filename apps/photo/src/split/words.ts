import { Tensor } from "onnxruntime-node"

import { cubic, resample, shrinkOrGrow } from "../resample.ts"
import type { Bitmap, Box, Line } from "./kinds.ts"
import { Known, mark } from "./known.ts"

export type TextRuns = {
  readonly find: (feed: Tensor) => Promise<Float32Array>
  readonly read: (feed: Tensor) => Promise<{ readonly scores: Float32Array; readonly each: number }>
  readonly letters: readonly string[]
}

const longest = 1600
const shortest = 1280
const mostGrown = 2
const step = 32
const mean = [0.485, 0.456, 0.406]
const spread = [0.229, 0.224, 0.225]
const inWord = 0.2
const surely = 0.45
const swell = 1.4
const readHigh = 48
const shared = 200
const nearlyOne = 1.4
const longLine = 4

export type Found = Box & { readonly lean?: number }

type Read = Omit<Line, "box">
const linesKnown = new Known<TextRuns, Read>(4_000)
const boxesKnown = new Known<TextRuns, readonly Found[]>(40)

const rounded = (value: number) => Math.max(step, Math.round(value / step) * step)

function sized({ rgb, width, height }: Bitmap, wide: number, high: number): Uint8ClampedArray {
  return resample(
    rgb,
    { width, height, channels: 3 },
    shrinkOrGrow(width, wide),
    shrinkOrGrow(height, high),
    Uint8ClampedArray,
  )
}

type Spread = { readonly across: number; readonly down: number; readonly both: number }

function leanOf({ across, down, both }: Spread): number | undefined {
  const apart = Math.hypot(across - down, 2 * both)
  const isLong = across + down + apart > longLine ** 2 * (across + down - apart)
  return isLong ? Math.atan2(2 * both, across - down) / 2 : undefined
}

function boxesIn(found: Float32Array, wide: number, high: number): Found[] {
  const seen = new Uint8Array(found.length)
  const boxes: Found[] = []
  const open: number[] = []
  for (let first = 0; first < found.length; first += 1) {
    if (seen[first] === 1 || found[first]! < inWord) continue
    let [left, right, top, bottom, sum, count] = [wide, 0, high, 0, 0, 0]
    let [sumX, sumY, squaresX, squaresY, products] = [0, 0, 0, 0, 0]
    open.push(first)
    seen[first] = 1
    for (let at = open.pop(); at !== undefined; at = open.pop()) {
      const x = at % wide
      const y = (at - x) / wide
      sum += found[at]!
      count += 1
      sumX += x
      sumY += y
      squaresX += x * x
      squaresY += y * y
      products += x * y
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      for (const next of [x > 0 ? at - 1 : -1, x < wide - 1 ? at + 1 : -1, at - wide, at + wide])
        if (next >= 0 && next < found.length && seen[next] === 0 && found[next]! >= inWord) {
          seen[next] = 1
          open.push(next)
        }
    }
    const [w, h] = [right - left + 1, bottom - top + 1]
    if (sum / count < surely || w < 3 || h < 3) continue
    const grow = (w * h * swell) / (2 * (w + h))
    const lean = leanOf({
      across: squaresX / count - (sumX / count) ** 2,
      down: squaresY / count - (sumY / count) ** 2,
      both: products / count - (sumX / count) * (sumY / count),
    })
    boxes.push({
      x: left - grow,
      y: top - grow,
      w: w + 2 * grow,
      h: h + 2 * grow,
      ...(lean === undefined ? {} : { lean }),
    })
  }
  return boxes
}

export function cutFrom({ rgb, width, height }: Bitmap, { x, y, w, h }: Box): Bitmap {
  const [left, top] = [Math.max(0, Math.floor(x)), Math.max(0, Math.floor(y))]
  const [right, bottom] = [Math.min(width, Math.ceil(x + w)), Math.min(height, Math.ceil(y + h))]
  const size = { width: Math.max(1, right - left), height: Math.max(1, bottom - top) }
  const out = new Uint8Array(size.width * size.height * 3)
  for (let row = 0; row < size.height; row += 1) {
    const from = ((top + row) * width + left) * 3
    out.set(rgb.subarray(from, from + size.width * 3), row * size.width * 3)
  }
  return { rgb: out, ...size }
}

export async function readLine(picture: Bitmap, box: Box, runs: TextRuns): Promise<Line> {
  const { read, letters } = runs
  const part = cutFrom(picture, box)
  const wide = Math.max(readHigh, Math.round((readHigh * part.width) / part.height))
  const pixels = resample(
    part.rgb,
    { width: part.width, height: part.height, channels: 3 },
    part.width > wide ? shrinkOrGrow(part.width, wide) : cubic(part.width, wide),
    part.height > readHigh ? shrinkOrGrow(part.height, readHigh) : cubic(part.height, readHigh),
    Uint8ClampedArray,
  )
  const key = `${String(wide)} ${mark(pixels)}`
  const known = linesKnown.get(runs, key)
  if (known !== undefined) return { box, ...known }
  const each = wide * readHigh
  const feed = new Float32Array(each * 3)
  for (let at = 0; at < each; at += 1)
    for (let part = 0; part < 3; part += 1) feed[part * each + at] = pixels[at * 3 + 2 - part]! / 127.5 - 1
  const { scores, each: kinds } = await read(new Tensor("float32", feed, [1, 3, readHigh, wide]))
  let [text, sum, count, last, weakest] = ["", 0, 0, 0, 1]
  for (let from = 0; from < scores.length; from += kinds) {
    let best = 0
    for (let kind = 1; kind < kinds; kind += 1) if (scores[from + kind]! > scores[from + best]!) best = kind
    if (best !== last && best !== 0) {
      text += letters[best - 1] ?? " "
      sum += scores[from + best]!
      count += 1
      if ((letters[best - 1] ?? " ") !== " ") weakest = Math.min(weakest, scores[from + best]!)
    }
    last = best
  }
  return { box, ...linesKnown.keep(runs, key, { text: text.trim(), sure: count === 0 ? 0 : sum / count, weakest }) }
}

async function boxesOf(picture: Bitmap, runs: TextRuns): Promise<readonly Found[]> {
  const long = Math.max(picture.width, picture.height)
  const scale = Math.min(mostGrown, Math.min(longest, Math.max(shortest, long)) / long)
  const [wide, high] = [rounded(picture.width * scale), rounded(picture.height * scale)]
  const pixels = sized(picture, wide, high)
  const key = [picture.width, picture.height, wide, mark(pixels)].join(" ")
  const known = boxesKnown.get(runs, key)
  if (known !== undefined) return known
  const each = wide * high
  const feed = new Float32Array(each * 3)
  for (let at = 0; at < each; at += 1)
    for (let part = 0; part < 3; part += 1)
      feed[part * each + at] = (pixels[at * 3 + 2 - part]! / 255 - mean[part]!) / spread[part]!
  const found = await runs.find(new Tensor("float32", feed, [1, 3, high, wide]))
  const [across, down] = [picture.width / wide, picture.height / high]
  const boxes = boxesIn(found, wide, high).map(({ x, y, w, h, ...rest }) => {
    const [left, top] = [Math.max(0, x * across), Math.max(0, y * down)]
    const [right, bottom] = [Math.min(picture.width, (x + w) * across), Math.min(picture.height, (y + h) * down)]
    return { ...rest, x: left, y: top, w: right - left, h: bottom - top }
  })
  return boxesKnown.keep(runs, key, boxes)
}

function bandsOf({ width, height }: Bitmap): { readonly y: number; readonly h: number }[] {
  const most = Math.max(longest, width)
  if (height <= most * nearlyOne) return [{ y: 0, h: height }]
  const count = Math.ceil((height - shared) / (most - shared))
  const h = Math.ceil((height + shared * (count - 1)) / count)
  return Array.from({ length: count }, (_, at) => ({ y: Math.min(at * (h - shared), height - h), h }))
}

export async function lineBoxes(picture: Bitmap, runs: TextRuns): Promise<Found[]> {
  const boxes: Found[] = []
  const bands = bandsOf(picture)
  for (const [at, { y, h }] of bands.entries()) {
    const [from, to] = [at === 0 ? 0 : y + shared / 2, at === bands.length - 1 ? picture.height : y + h - shared / 2]
    const found = await boxesOf(cutFrom(picture, { x: 0, y, w: picture.width, h }), runs)
    boxes.push(
      ...found
        .map((box) => ({ ...box, y: box.y + y }))
        .filter((box) => box.y + box.h / 2 >= from && box.y + box.h / 2 < to),
    )
  }
  return boxes.toSorted((a, b) => a.y - b.y || a.x - b.x)
}
