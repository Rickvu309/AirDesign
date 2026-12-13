import { readStoredPicture } from "@airdesign/catalog"
import { limits, pathLimit, type Point } from "@airdesign/doom"
import { charged, handBackIfDrawn } from "./call-budget.js"
import type { TraceCrop as Rect, Traced } from "./deck-host.js"
import { imageReasons } from "./named-image.js"
import type { OperationContext } from "./operation.js"

const channels = ["red", "green", "blue", "luma"]
type Part = { box: Rect; d: string }
const span = 96

function binary({ rgba, width, height }: Traced, channel: number, threshold: number) {
  const ink = new Uint8Array(width * height)
  for (let i = 0; i < ink.length; i++) {
    const k = i * 4
    const value = channel < 3 ? rgba[k + channel]! * 1000 : rgba[k]! * 299 + rgba[k + 1]! * 587 + rgba[k + 2]! * 114
    ink[i] = (255_000 - value) * rgba[k + 3]! > (255 - threshold) * 255_000 ? 1 : 0
  }
  return ink
}

function simplified(points: Point[]) {
  const out: Point[] = []
  function emit(i: number, j: number, depth: number) {
    const a = points[i]!,
      b = points[j]!,
      dx = b.x - a.x,
      dy = b.y - a.y
    let best = 0.35 * Math.hypot(dx, dy),
      at = -1
    for (let k = i + 1; k < j; k++) {
      const p = points[k]!,
        d = Math.abs(dx * (p.y - a.y) - dy * (p.x - a.x))
      if (d > best) {
        best = d
        at = k
      }
    }
    if (at === -1) out.push(a)
    else if (depth === 0) out.push(...points.slice(i, j))
    else {
      emit(i, at, depth - 1)
      emit(at, j, depth - 1)
    }
  }
  const middle = Math.floor(points.length / 2)
  points.push(points[0]!)
  emit(0, middle, 12)
  emit(middle, points.length - 1, 12)
  return out.length >= 3 ? out : points.slice(0, -1)
}

function contours(ink: Uint8Array, width: number, { x, y, w, h }: Rect) {
  const stride = w + 1
  const edges = new Uint8Array(stride * (h + 1))
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const at = (row + y) * width + x + col
      if (!ink[at]) continue
      const i = row * stride + col
      if (!row || !ink[at - width]) edges[i]! |= 1
      if (col === w - 1 || !ink[at + 1]) edges[i + 1]! |= 2
      if (row === h - 1 || !ink[at + width]) edges[i + stride + 1]! |= 4
      if (!col || !ink[at - 1]) edges[i + stride]! |= 8
    }
  }
  const move = [1, stride, -1, -stride]
  const unit = (v: number) => (v === 0 ? "0" : String(Math.round(v * 1000) / 1000).replace(/^0\./, "."))
  const rings: Point[][] = []
  let count = 0,
    extentX = w,
    extentY = h
  for (let start = 0; start < edges.length; start++) {
    while (edges[start]) {
      let pos = start,
        dir = 31 - Math.clz32(edges[start]!)
      const vertices: Point[] = []
      do {
        vertices.push({ x: pos % stride, y: Math.floor(pos / stride) })
        edges[pos]! ^= 1 << dir
        pos += move[dir]!
        if (edges[pos]! & (1 << ((dir + 1) % 4))) dir = (dir + 1) % 4
        else if (!(edges[pos]! & (1 << dir))) dir = (dir + 3) % 4
      } while (pos !== start)
      const ring = vertices.map((p, i) => {
        if (p.x === w || p.y === h) {
          const col = x + p.x,
            at = (y + p.y) * width + col
          if (col > 0 && col < width && ink[at] && ink[at - 1] && ink[at - width] && ink[at - width - 1]) {
            if (p.x === w) extentX = w + 1
            if (p.y === h) extentY = h + 1
            return { x: p.x === w ? extentX : p.x, y: p.y === h ? extentY : p.y }
          }
          return p
        }
        if (!p.x || !p.y) return p
        const a = vertices[(i + vertices.length - 1) % vertices.length]!,
          b = vertices[(i + 1) % vertices.length]!
        return { x: (a.x + 2 * p.x + b.x) / 4, y: (a.y + 2 * p.y + b.y) / 4 }
      })
      const points = simplified(ring)
      count += points.length
      if (count * 4 > pathLimit) return
      rings.push(points)
    }
  }
  let d = ""
  for (const points of rings) {
    for (const [i, p] of points.entries()) {
      d += (i ? "L" : "M") + unit(p.x / extentX) + " " + unit(p.y / extentY)
    }
    d += "Z"
    if (d.length > pathLimit) return
  }
  return { d, w: extentX, h: extentY }
}

function inkBox(ink: Uint8Array, width: number, { x, y, w, h }: Rect) {
  let left = x + w,
    right = x,
    top = y + h,
    bottom = y,
    count = 0
  for (let row = y; row < y + h; row++) {
    for (let col = x; col < x + w; col++) {
      if (!ink[row * width + col]) continue
      count++
      left = Math.min(left, col)
      right = Math.max(right, col + 1)
      top = Math.min(top, row)
      bottom = row + 1
    }
  }
  if (!count) return
  const box = { x: left, y: top, w: right - left, h: bottom - top }
  return { box, solid: box.w * box.h === count }
}

async function trace(pixels: Traced, channel: number, threshold: number, box: Rect) {
  const { width, height } = pixels
  const scale = Math.min(box.w / width, box.h / height)
  const left = box.x + (box.w - width * scale) / 2,
    top = box.y + (box.h - height * scale) / 2
  const ink = charged(() => binary(pixels, channel, threshold))
  const layers: Part[] = []
  function tile(region: Rect): boolean {
    const area = inkBox(ink, width, region)
    if (!area) return true
    const rect = area.box
    const path = contours(ink, width, rect)
    const { x, y, w, h } = rect
    if (path === undefined) {
      if (w >= h) {
        const a = Math.floor(w / 2)
        return tile({ ...rect, w: a }) && tile({ ...rect, x: x + a, w: w - a })
      }
      const a = Math.floor(h / 2)
      return tile({ ...rect, h: a }) && tile({ ...rect, y: y + a, h: h - a })
    }
    layers.push({ box: { x: left + x * scale, y: top + y * scale, w: path.w * scale, h: path.h * scale }, d: path.d })
    return layers.length < limits.elements
  }
  const full = { x: 0, y: 0, w: width, h: height }
  const area = charged(() => inkBox(ink, width, full))
  if (!area) return []
  if (area.solid) {
    const { x, y, w, h } = area.box
    return [{ box: { x: left + x * scale, y: top + y * scale, w: w * scale, h: h * scale }, d: "M0 0L1 0L1 1L0 1Z" }]
  }
  for (let y = 0; y < height; y += span) {
    for (let x = 0; x < width; x += span) {
      await handBackIfDrawn()
      if (!charged(() => tile({ x, y, w: Math.min(span, width - x), h: Math.min(span, height - y) }))) return
    }
  }
  return layers
}

export async function traceLayers(at: OperationContext, raw: unknown) {
  if (
    !raw ||
    typeof raw !== "object" ||
    Object.keys(raw).some((k) => !["image", "box", "size", "threshold", "channel", "crop"].includes(k))
  )
    return "Give trace an image hash, box and optional crop, size, channel and threshold."
  const {
    image,
    box,
    size = 960,
    threshold = 128,
    crop,
    channel = "luma",
  } = raw as { image: unknown; box: Rect; size: number; threshold: number; crop?: Rect; channel: string }
  const asset = readStoredPicture(image)
  if (
    !asset ||
    !box ||
    ![box.x, box.y, box.w, box.h].every(Number.isFinite) ||
    box.w <= 0 ||
    box.h <= 0 ||
    Object.keys(box).some((k) => !["x", "y", "w", "h"].includes(k))
  )
    return "Use the hash of a picture in this deck and a positive box."
  if (
    !Number.isInteger(size) ||
    size < 16 ||
    size > 1600 ||
    !Number.isInteger(threshold) ||
    threshold < 1 ||
    threshold > 255
  )
    return "Set size to 16 to 1,600 pixels and threshold to 1 to 255."
  const component = channels.indexOf(channel)
  if (component < 0) return "Choose luma, red, green or blue for the trace channel."
  if (
    crop !== undefined &&
    (!crop ||
      ![crop.x, crop.y, crop.w, crop.h].every(Number.isSafeInteger) ||
      crop.x < 0 ||
      crop.y < 0 ||
      crop.w <= 0 ||
      crop.h <= 0 ||
      Object.keys(crop).some((k) => !["x", "y", "w", "h"].includes(k)))
  )
    return "Give crop as {x,y,w,h} in whole source pixels with positive width and height."
  const pixels = await at.traceImage(asset, size, crop)
  if (pixels === "many") return "Use up to four trace passes per call. Send the rest in another call."
  if (pixels === "busy") return imageReasons.busy
  if (pixels === "spent") return "The picture drawing budget is spent. Try again later."
  if (!pixels) return "Could not read this deck picture. Check the hash and keep the crop inside the picture."
  const layers = await trace(pixels, component, threshold, box)
  if (!layers) return "Too many contours. Reduce trace size."
  return layers.length ? layers : "No ink found. Raise threshold or choose darker art."
}
