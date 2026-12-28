import * as hb from "harfbuzzjs/lazy"
import { type Layer, type Sheets, sheets, type Tools } from "./brush.js"
import type { Matrix } from "./geometry.js"
import type { Area } from "./type-pieces.js"

type Stop = { readonly offset: number; readonly color: string | undefined }
type Fill =
  | { readonly kind: "plain"; readonly color: string | undefined }
  | { readonly kind: "linear" | "radial"; readonly along: readonly number[]; readonly stops: readonly Stop[] }

type Step =
  | { readonly do: "turn"; readonly matrix: Matrix }
  | { readonly do: "cut"; readonly path: string }
  | { readonly do: "fill"; readonly fill: Fill }
  | { readonly do: "back" | "group" }
  | { readonly do: "lay"; readonly mode: GlobalCompositeOperation }

export type GlyphPaint = { readonly em: number; readonly box: Area; readonly steps: readonly Step[] }

const modes: Readonly<Record<number, GlobalCompositeOperation>> = {
  1: "copy",
  4: "destination-over",
  5: "source-in",
  6: "destination-in",
  7: "source-out",
  8: "destination-out",
  9: "source-atop",
  10: "destination-atop",
  11: "xor",
  12: "lighter",
  13: "screen",
  14: "overlay",
  15: "darken",
  16: "lighten",
  17: "color-dodge",
  18: "color-burn",
  19: "hard-light",
  20: "soft-light",
  21: "difference",
  22: "exclusion",
  23: "multiply",
  24: "hue",
  25: "saturation",
  26: "color",
  27: "luminosity",
}

type Told = { readonly isForeground: boolean; readonly color: hb.Color }
const colorOf = ({ isForeground, color: { red, green, blue, alpha } }: Told) =>
  isForeground ? undefined : `rgb(${String(red)} ${String(green)} ${String(blue)} / ${String(alpha / 255)})`

const stopsOf = ({ colorStops }: hb.ColorLine): readonly Stop[] =>
  colorStops
    .map((stop) => ({ offset: stop.offset, color: colorOf(stop) }))
    .toSorted((one, other) => one.offset - other.offset)

export function glyphReader() {
  let steps: Step[] = []
  const paint = new hb.PaintFuncs()
  const back = () => steps.push({ do: "back" })
  paint.setPushTransformFunc((a, b, c, d, e, f) => steps.push({ do: "turn", matrix: [a, b, c, d, e, f] }))
  paint.setPopTransformFunc(back)
  paint.setPushClipGlyphFunc((glyph, font) => steps.push({ do: "cut", path: font.glyphToPath(glyph) }))
  paint.setPushClipRectangleFunc((left, low, right, high) =>
    steps.push({
      do: "cut",
      path: `M${String(left)} ${String(low)}H${String(right)}V${String(high)}H${String(left)}Z`,
    }),
  )
  paint.setPopClipFunc(back)
  paint.setColorFunc((isForeground, color) =>
    steps.push({ do: "fill", fill: { kind: "plain", color: colorOf({ isForeground, color }) } }),
  )
  paint.setLinearGradientFunc((line, x0, y0, x1, y1, x2, y2) => {
    const [ax, ay, bx, by] = [x1 - x0, y1 - y0, y2 - y0, x0 - x2]
    const long = bx * bx + by * by
    const share = long === 0 ? 1 : (ax * bx + ay * by) / long
    const along = long === 0 ? [x0, y0, x1, y1] : [x0, y0, x0 + bx * share, y0 + by * share]
    steps.push({ do: "fill", fill: { kind: "linear", along, stops: stopsOf(line) } })
  })
  paint.setRadialGradientFunc((line, ...circles) =>
    steps.push({ do: "fill", fill: { kind: "radial", along: circles.slice(0, 6) as number[], stops: stopsOf(line) } }),
  )
  paint.setSweepGradientFunc((line) =>
    steps.push({ do: "fill", fill: { kind: "plain", color: stopsOf(line)[0]?.color } }),
  )
  paint.setPushGroupFunc(() => steps.push({ do: "group" }))
  paint.setPopGroupFunc((mode) => steps.push({ do: "lay", mode: modes[mode] ?? "source-over" }))

  return function read(font: hb.Font, glyph: number, em: number): GlyphPaint | undefined {
    steps = []
    if (!font.paintGlyphOrFail(glyph, paint) || steps.length === 0) return undefined
    const {
      xBearing: x,
      yBearing,
      width: w,
      height,
    } = font.glyphExtents(glyph) ?? {
      xBearing: 0,
      yBearing: em,
      width: em * 1.5,
      height: -em * 1.5,
    }
    const pad = em / 32
    return { em, box: { x: x - pad, y: -yBearing - pad, w: w + pad * 2, h: pad * 2 - height }, steps }
  }
}

const mixed = (from: number, to: number, share: number) => from + (to - from) * share

function inkOf(brush: Layer["brush"], fill: Fill, own: string): string | CanvasGradient {
  if (fill.kind === "plain") return fill.color ?? own
  const { along, stops } = fill
  const [first, last] = [stops[0]?.offset ?? 0, stops.at(-1)?.offset ?? 1]
  const half = along.length / 2
  const at = (share: number) => along.slice(0, half).map((from, each) => mixed(from, along[half + each]!, share))
  if (last <= first) return stops.at(-1)?.color ?? own
  const [a, b] = [at(first), at(last)]
  const ink =
    fill.kind === "linear"
      ? brush.createLinearGradient(a[0]!, a[1]!, b[0]!, b[1]!)
      : brush.createRadialGradient(a[0]!, a[1]!, Math.max(0, a[2]!), b[0]!, b[1]!, Math.max(0, b[2]!))
  for (const { offset, color } of stops) ink.addColorStop((offset - first) / (last - first), color ?? own)
  return ink
}

const wide = 1e5

function painted({ path }: Tools, { take, give }: Sheets, { em, box, steps }: GlyphPaint, own: string, scale: number) {
  const region = { x: 0, y: 0, w: Math.ceil((box.w / em) * scale), h: Math.ceil((box.h / em) * scale) }
  const unit = scale / em
  const layers = [take(region)]
  layers[0]!.brush.save()
  layers[0]!.brush.setTransform(unit, 0, 0, -unit, -box.x * unit, -box.y * unit)
  for (const step of steps) {
    const { brush } = layers.at(-1)!
    if (step.do === "turn" || step.do === "cut") brush.save()
    if (step.do === "turn") brush.transform(...step.matrix)
    if (step.do === "cut") brush.clip(path(step.path))
    if (step.do === "back") brush.restore()
    if (step.do === "fill") {
      brush.fillStyle = inkOf(brush, step.fill, own)
      brush.fillRect(-wide, -wide, wide * 2, wide * 2)
    }
    if (step.do === "group") {
      const above = take(region)
      above.brush.save()
      above.brush.setTransform(brush.getTransform())
      layers.push(above)
    }
    if (step.do === "lay") {
      const done = layers.pop()!
      done.brush.restore()
      const { brush: below } = layers.at(-1)!
      below.save()
      below.setTransform(1, 0, 0, 1, 0, 0)
      below.globalCompositeOperation = step.mode
      below.drawImage(done.sheet, 0, 0)
      below.restore()
      give(done)
    }
  }
  layers[0]!.brush.restore()
  return { layer: layers[0]!, box, em, scale }
}

type Stamp = ReturnType<typeof painted>
const sizes = { least: 5, most: 10, pixels: 2 ** 24 } as const
const pixelsOf = ({ layer: { sheet } }: Stamp) => sheet.width * sheet.height
const takesInk = ({ steps }: GlyphPaint) =>
  steps.some(
    (step) =>
      step.do === "fill" &&
      (step.fill.kind === "plain" ? [step.fill] : step.fill.stops).some(({ color }) => color === undefined),
  )

export function stamps(tools: Tools) {
  const pool = sheets(tools)
  const kept = new Map<string, Stamp>()
  let pixels = 0

  return function stamp({ brush }: Layer, key: string, paint: GlyphPaint, own: string, tall: number) {
    const level = Math.min(sizes.most, Math.max(sizes.least, Math.ceil(Math.log2(tall))))
    const name = `${key}\n${takesInk(paint) ? own : ""}\n${String(level)}`
    const found = kept.get(name)
    const held = found ?? painted(tools, pool, paint, own, 2 ** level)
    if (found === undefined) pixels += pixelsOf(held)
    kept.delete(name)
    kept.set(name, held)
    for (const [old, stale] of kept) {
      if (pixels <= sizes.pixels || stale === held) break
      kept.delete(old)
      pool.give(stale.layer)
      pixels -= pixelsOf(stale)
    }
    const {
      box,
      em,
      scale,
      layer: { sheet },
    } = held
    const size = em / scale
    brush.drawImage(sheet, box.x, box.y, sheet.width * size, sheet.height * size)
  }
}
