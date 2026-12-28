import {
  gradientMiddle,
  type Hex,
  type Outline,
  ownsArt,
  type Resolved,
  type ResolvedPaint,
  roundedRectPath,
  straightStops,
} from "@airdesign/doom"
import { type Brush, lay, setMatrix, type Sheet, type Sheets, type Tools } from "./brush.js"
import { cornersOfBox, cutsCleanly, insideBy, outsideOf } from "./edges.js"
import { around, cornersIn, grown, type Matrix, shared } from "./geometry.js"

type Image = Extract<ResolvedPaint, { kind: "image" }>
type Gradient = Extract<ResolvedPaint, { kind: "gradient" }>
export type Picture = {
  readonly source: CanvasImageSource
  readonly width: number
  readonly height: number
  readonly frame?: number
}
export type Pictures = (asset: string) => Picture | undefined
type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export const tint = (color: Hex, opacity: number): string => {
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16))
  return `rgba(${String(r)}, ${String(g)}, ${String(b)}, ${String(opacity)})`
}

const stopped = (gradient: CanvasGradient, { stops }: Gradient) => {
  let floor = 0
  for (const { at, color, opacity = 1 } of straightStops(stops)) {
    floor = Math.max(floor, Math.min(1, Math.max(0, at)))
    gradient.addColorStop(floor, tint(color, opacity))
  }
  return gradient
}

export function gradientOver(brush: Brush, paint: Gradient, { x, y, w, h }: Rect): CanvasGradient {
  const radians = (paint.angle * Math.PI) / 180
  const [dx, dy] = [Math.cos(radians), Math.sin(radians)]
  const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2
  const [cx, cy] = [x + w / 2, y + h / 2]
  return stopped(brush.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half), paint)
}

function fillGradient(brush: Brush, paint: Gradient, shape: Path2D, w: number, h: number) {
  if (paint.shape === "linear") {
    brush.fillStyle = gradientOver(brush, paint, { x: 0, y: 0, w, h })
    brush.fill(shape)
    return
  }
  const { x: cx, y: cy } = paint.center ?? gradientMiddle
  const { x: rx, y: ry } = paint.radius ?? gradientMiddle
  brush.clip(shape)
  brush.transform(w * rx, 0, 0, h * ry, cx * w, cy * h)
  brush.fillStyle = stopped(brush.createRadialGradient(0, 0, 0, 0, 0, 1), paint)
  brush.fillRect(-cx / rx, -cy / ry, 1 / rx, 1 / ry)
}

const mostTiles = 10_000
const glanced = 256
const barely = 1e-3

function tiles(w: number, h: number, wide: number, tall: number): Rect[] {
  const start = (room: number, side: number) => {
    const offset = ((room - side) / 2) % side
    return offset > 0 ? offset - side : offset
  }
  const found: Rect[] = []
  for (let y = start(h, tall); y < h; y += tall)
    for (let x = start(w, wide); x < w && found.length < mostTiles; x += wide) found.push({ x, y, w: wide, h: tall })
  return found
}

function placesOf({ fit, crop }: Image, w: number, h: number, { width, height }: Picture): Rect[] {
  if (!(width > 0 && height > 0 && w > 0 && h > 0)) return []
  if (fit === "tile") return tiles(w, h, width, height)
  if (fit === "crop" && crop !== undefined) {
    const [wide, tall] = [w / crop.w, h / crop.h]
    const x = crop.w >= 1 ? 0 : ((w - wide) * crop.x) / (1 - crop.w)
    const y = crop.h >= 1 ? 0 : ((h - tall) * crop.y) / (1 - crop.h)
    return [{ x, y, w: wide, h: tall }]
  }
  const scale = fit === "fit" ? Math.min(w / width, h / height) : Math.max(w / width, h / height)
  const [wide, tall] = [width * scale, height * scale]
  return [{ x: (w - wide) / 2, y: (h - tall) / 2, w: wide, h: tall }]
}

type Filters = NonNullable<Image["filters"]>

function developed(data: Uint8ClampedArray, { exposure = 0, contrast = 0, saturation = 0 }: Filters) {
  const lit = Float64Array.from({ length: 256 }, (_, value) => {
    const bright = Math.min(255, value * (1 + exposure))
    return Math.min(255, Math.max(0, (bright - 127.5) * (1 + contrast) + 127.5))
  })
  const kept = 1 + saturation
  for (let at = 0; at < data.length; at += 4) {
    const r = lit[data[at]!]!
    const g = lit[data[at + 1]!]!
    const b = lit[data[at + 2]!]!
    const grey = 0.213 * r + 0.715 * g + 0.072 * b
    data[at] = grey + (r - grey) * kept
    data[at + 1] = grey + (g - grey) * kept
    data[at + 2] = grey + (b - grey) * kept
  }
}

type Boxed = {
  readonly w: number
  readonly h: number
  readonly corners: ReturnType<typeof cornersOfBox>
  readonly oval?: boolean
}
const spareOf = (from: number, side: number, room: number, need: number) => {
  const beyond = (over: number) => (over < -1e-3 ? 0 : Math.max(0, need - over))
  return [beyond(-from), beyond(from + side - room)] as const
}

type Placed = { readonly picture: Picture; readonly places: readonly Rect[] }

export function filler({ sheet, path }: Tools, pool: Sheets, pictures: Pictures, hasty: () => boolean) {
  function paintShaped(brush: Brush, source: CanvasImageSource, place: Rect, shape: Path2D, held?: Rect) {
    const { a, b, c, d, e, f } = brush.getTransform()
    const matrix: Matrix = [a, b, c, d, e, f]
    const room = { x: 0, y: 0, w: brush.canvas.width, h: brush.canvas.height }
    const spanOf = (rect: Rect) => grown(around(cornersIn(matrix, rect)), 1)
    const area = shared(spanOf(place), held === undefined ? room : shared(spanOf(held), room))
    if (area.w === 0) return
    const group = pool.take(area)
    group.brush.imageSmoothingEnabled = true
    group.brush.imageSmoothingQuality = "high"
    setMatrix(group.brush, matrix, area)
    group.brush.drawImage(source, place.x, place.y, place.w, place.h)
    group.brush.globalCompositeOperation = "destination-in"
    group.brush.fillStyle = "black"
    group.brush.fill(shape)
    lay({ brush, region: room }, group, brush.globalAlpha)
    pool.give(group)
  }

  function paintPicture(brush: Brush, { picture, places }: Placed, shape: Path2D, { w, h, corners, oval }: Boxed) {
    const { source, width, height } = picture
    brush.imageSmoothingEnabled = true
    brush.imageSmoothingQuality = "high"
    const { a, b, c, d, e, f } = brush.getTransform()
    const { width: across, height: down } = brush.canvas
    const [place, ...others] = places
    const zoom = Math.sqrt(Math.abs(a * d - b * c))
    const hard = () => {
      brush.clip(shape)
      for (const each of places) brush.drawImage(source, each.x, each.y, each.w, each.h)
    }
    if (place === undefined || others.length > 0 || zoom === 0 || hasty()) return hard()
    if (cutsCleanly([a, b, c, d, e, f], { w, h }, corners, { w: across, h: down })) return hard()
    if (corners === null)
      return paintShaped(brush, source, place, shape, oval === true ? { x: 0, y: 0, w, h } : undefined)
    const ink = brush.createPattern(source, "no-repeat")
    if (ink === null) return hard()
    const need = 0.5 * Math.max(1 / zoom, place.w / width)
    const [left, right] = spareOf(place.x, place.w, w, need)
    const [top, bottom] = spareOf(place.y, place.h, h, need)
    const [wide, tall] = [(place.w + left + right) / width, (place.h + top + bottom) / height]
    ink.setTransform({ a: wide, b: 0, c: 0, d: tall, e: place.x - left, f: place.y - top })
    brush.fillStyle = ink
    const inset = 0.48 / zoom
    if (Math.min(w, h) <= 4 * inset) {
      brush.fill(shape)
      return
    }
    const inner = insideBy(inset, { w, h }, corners)
    const at = path()
    at.addPath(path(inner), { a: 1, b: 0, c: 0, d: 1, e: inset, f: inset })
    const around = path(outsideOf(""))
    around.addPath(at)
    brush.save()
    brush.clip(around, "evenodd")
    brush.fill(shape)
    brush.restore()
    brush.clip(at)
    brush.drawImage(source, place.x, place.y, place.w, place.h)
  }

  const made = new Map<string, Picture>()
  const whole = new WeakMap<object, boolean>()

  function isWhole({ source, frame }: Picture): boolean {
    if (frame !== undefined) return true
    const known = whole.get(source)
    if (known !== undefined) return known
    const brush = sheet(glanced, glanced).getContext("2d")!
    brush.imageSmoothingQuality = "high"
    brush.drawImage(source, 0, 0, glanced, glanced)
    const found = brush.getImageData(0, 0, glanced, glanced).data.every((value, at) => at % 4 < 3 || value > 254)
    whole.set(source, found)
    return found
  }

  function hides(paint: ResolvedPaint, { w, h }: Pick<Boxed, "w" | "h">): boolean {
    if (paint.opacity < 1 || paint.kind === "gradient") return false
    if (paint.kind === "solid") return true
    const picture = pictures(paint.asset)
    if (picture === undefined || paint.fit === "tile" || !isWhole(picture)) return false
    return placesOf(paint, w, h, picture).some(
      ({ x, y, w: wide, h: tall }) => x <= barely && y <= barely && x + wide >= w - barely && y + tall >= h - barely,
    )
  }

  function ready({ asset, filters, recolor }: Image): Picture | undefined {
    const plain = pictures(asset)
    if (plain === undefined || (filters === undefined && recolor === undefined)) return plain
    const key = JSON.stringify([asset, filters, recolor])
    const held = made.get(key)
    if (held !== undefined && held.frame === plain.frame) return held
    const { source, ...kept } = plain
    const { width, height } = plain
    const canvas: Sheet = sheet(width, height)
    const brush = canvas.getContext("2d")!
    brush.drawImage(source, 0, 0, width, height)
    if (recolor !== undefined) {
      brush.globalCompositeOperation = "source-in"
      brush.fillStyle = recolor
      brush.fillRect(0, 0, width, height)
    } else if (filters !== undefined) {
      const read = brush.getImageData(0, 0, width, height)
      developed(read.data, filters)
      brush.putImageData(read, 0, 0)
    }
    const picture = { ...kept, source: canvas }
    made.set(key, picture)
    return picture
  }

  function fill(brush: Brush, paint: ResolvedPaint, shape: Path2D, box: Boxed, rule?: "evenodd") {
    const { w, h } = box
    if (paint.opacity <= 0) return
    brush.save()
    brush.globalAlpha *= paint.opacity
    if (paint.kind === "solid") {
      brush.fillStyle = paint.color
      brush.fill(shape, rule ?? "nonzero")
    } else if (paint.kind === "gradient") fillGradient(brush, paint, shape, w, h)
    else {
      const picture = ready(paint)
      if (picture !== undefined) paintPicture(brush, { picture, places: placesOf(paint, w, h, picture) }, shape, box)
    }
    brush.restore()
  }

  function body(brush: Brush, node: Resolved, outline: Outline) {
    const { geometry, fills, box } = node
    if (fills.length === 0 || geometry?.kind === "line" || ownsArt(geometry)) return
    const only = fills.length === 1 ? fills[0] : undefined
    const rule = geometry?.kind === "path" && geometry.fillRule === "evenodd" ? "evenodd" : undefined
    const shape = path(outline.fill ?? roundedRectPath(box.w, box.h, [0, 0, 0, 0]))
    if (geometry?.kind === "path" && geometry.fillStroke === true && only?.kind === "solid" && only.opacity === 1) {
      brush.strokeStyle = only.color
      brush.lineWidth = 2
      brush.lineJoin = "round"
      brush.setLineDash([])
      brush.stroke(shape)
    }
    const boxed = { w: box.w, h: box.h, corners: cornersOfBox(node), oval: geometry?.kind === "ellipse" }
    const lowest = fills.findLastIndex((paint) => hides(paint, box))
    for (const paint of fills.slice(Math.max(0, lowest))) fill(brush, paint, shape, boxed, rule)
  }

  return { fill, body, hides }
}
