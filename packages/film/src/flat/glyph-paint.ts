import { type Layer, type Sheets, sheets, type Tools } from "./brush.js"
import type { Matrix } from "./geometry.js"
import type { Area } from "./type-pieces.js"

export type Stop = { readonly offset: number; readonly color: string | undefined }
type Fill =
  | { readonly kind: "plain"; readonly color: string | undefined }
  | { readonly kind: "linear" | "radial"; readonly along: readonly number[]; readonly stops: readonly Stop[] }

export type Step =
  | { readonly do: "turn"; readonly matrix: Matrix }
  | { readonly do: "cut"; readonly path: string }
  | { readonly do: "fill"; readonly fill: Fill }
  | { readonly do: "back" | "group" }
  | { readonly do: "lay"; readonly mode: GlobalCompositeOperation }

export type GlyphPaint = { readonly em: number; readonly box: Area; readonly steps: readonly Step[] }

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
const sizes = { least: 5, most: 10, pixels: 2 ** 25 } as const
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
