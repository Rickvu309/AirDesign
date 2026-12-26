import type * as doom from "@airdesign/doom"
import { Content, type Matrix, num } from "./content.js"
import type { Picture } from "./library.js"
import { paintSvg } from "./svg-art.js"

type ImagePaint = Extract<doom.ResolvedPaint, { kind: "image" }>

export type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const tileLimit = 10_000

function tiles(w: number, h: number, iw: number, ih: number): Rect[] {
  const start = (room: number, side: number) => {
    const offset = ((room - side) / 2) % side
    return offset > 0 ? offset - side : offset
  }
  const out: Rect[] = []
  for (let y = start(h, ih); y < h; y += ih)
    for (let x = start(w, iw); x < w; x += iw) {
      if (out.length >= tileLimit) return out
      out.push({ x, y, w: iw, h: ih })
    }
  return out
}

export function placements(
  paint: Pick<ImagePaint, "fit" | "crop">,
  w: number,
  h: number,
  iw: number,
  ih: number,
): Rect[] {
  if (!(iw > 0 && ih > 0 && w > 0 && h > 0)) return []
  if (paint.fit === "tile") return tiles(w, h, iw, ih)
  if (paint.fit === "crop" && paint.crop !== undefined) {
    const { x, y, w: cw, h: ch } = paint.crop
    const [dw, dh] = [w / cw, h / ch]
    return [{ x: cw >= 1 ? 0 : ((w - dw) * x) / (1 - cw), y: ch >= 1 ? 0 : ((h - dh) * y) / (1 - ch), w: dw, h: dh }]
  }
  const scale = paint.fit === "fit" ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih)
  const [dw, dh] = [iw * scale, ih * scale]
  return [{ x: (w - dw) / 2, y: (h - dh) / 2, w: dw, h: dh }]
}

const shown: Readonly<Record<number, (px: number, py: number) => readonly [number, number]>> = {
  1: (px, py) => [px, py],
  2: (px, py) => [1 - px, py],
  3: (px, py) => [1 - px, 1 - py],
  4: (px, py) => [px, 1 - py],
  5: (px, py) => [py, px],
  6: (px, py) => [1 - py, px],
  7: (px, py) => [1 - py, 1 - px],
  8: (px, py) => [py, 1 - px],
}

export function imageMatrix({ x, y, w, h }: Rect, orientation = 1): Matrix {
  const turn = shown[orientation] ?? shown[1]!
  const at = (u: number, v: number) => {
    const [dx, dy] = turn(u, 1 - v)
    return [x + w * dx, y + h * dy] as const
  }
  const [e, f] = at(0, 0)
  const [ux, uy] = at(1, 0)
  const [vx, vy] = at(0, 1)
  return [ux - e, uy - f, vx - e, vy - f, e, f]
}

const steadySide = 100
const everywhere = "-16000 -16000 32000 32000 re f"

function steadySize({ art, width, height }: Extract<Picture, { kind: "svg" }>) {
  if (art.stretch === true) return { width, height }
  const [, , w = 0, h = 0] = art.viewBox.split(/[\s,]+/).map(Number)
  const needed = steadySide / Math.max(w, h)
  const tens = 10 ** Math.floor(Math.log10(needed))
  const exact = Math.max(0.001, [1, 2, 5, 10].map((step) => step * tens).find((scale) => scale >= needed) ?? needed)
  const grow = exact / Math.min(width / w, height / h)
  return Number.isFinite(grow) && grow > 0 ? { width: width * grow, height: height * grow } : { width, height }
}

function drawPicture(content: Content, picture: Picture, paint: ImagePaint, rects: readonly Rect[]): void {
  if (picture.kind === "svg") {
    const art = new Content(content.resources)
    const { width, height } = steadySize(picture)
    paintSvg(art, picture.art, width, height, {}, 1, { x: -width, y: -height, w: 3 * width, h: 3 * height })
    const form = content.resources.group(art)
    for (const rect of rects)
      content.saved(() => content.transform([rect.w / width, 0, 0, rect.h / height, rect.x, rect.y]).op(`${form} Do`))
    return
  }
  const ref = content.resources.library.image(paint.asset, paint.recolor === undefined ? paint.filters : undefined)
  if (ref === undefined) return
  const name = content.resources.xobject(ref)
  const orientation = picture.kind === "jpeg" ? picture.jpeg.orientation : 1
  for (const rect of rects) content.saved(() => content.transform(imageMatrix(rect, orientation)).op(`${name} Do`))
}

export function paintImage(content: Content, paint: ImagePaint, w: number, h: number, shape: string): void {
  const picture = content.resources.library.picture(paint.asset)
  if (picture === undefined) return
  const rects = placements(paint, w, h, picture.width, picture.height)
  if (rects.length === 0) return
  content.saved(() => {
    content.op(`${shape} W n`).alpha(paint.opacity)
    if (paint.recolor === undefined) {
      drawPicture(content, picture, paint, rects)
      return
    }
    const mask = new Content(content.resources)
    drawPicture(mask, picture, paint, rects)
    content
      .op(`${content.resources.softMask("Alpha", mask)} gs`)
      .fillColor(paint.recolor)
      .op(`0 0 ${num(w)} ${num(h)} re f`)
  })
  if (picture.kind === "svg" && JSON.stringify(picture.art).includes('"evenodd"'))
    content.saved(() => content.alpha(0).op(everywhere))
}
