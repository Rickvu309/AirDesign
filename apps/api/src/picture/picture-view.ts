import { fileURLToPath } from "node:url"

import type { ScreenshotArea, ScreenshotView } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { type Canvas, GlobalFonts } from "@napi-rs/canvas"

type Size = { readonly w: number; readonly h: number }

const zoomLook = { margin: 0.08, least: 4, thinnest: 1 / 8, soft: 1.5, tall: 1.4 } as const
const gridLook = { divisions: 8.5, room: 5, steps: [1, 2, 2.5, 5, 10], text: 0.0125, leastText: 11 } as const

const geist = new URL("../../fonts/Geist[wght].ttf", import.meta.url)
let registered: ReturnType<typeof GlobalFonts.registerFromPath> | undefined

export function numbersFont(size: number): string {
  registered ??= GlobalFonts.registerFromPath(fileURLToPath(geist))
  return `${String(size)}px Geist`
}

function clamped({ x, y, w, h }: ScreenshotArea, size: Size): ScreenshotArea | undefined {
  const left = Math.max(0, x)
  const top = Math.max(0, y)
  const right = Math.min(size.w, x + w)
  const bottom = Math.min(size.h, y + h)
  return right > left && bottom > top ? { x: left, y: top, w: right - left, h: bottom - top } : undefined
}

function thickened({ x, y, w, h }: ScreenshotArea, size: Size): ScreenshotArea {
  const thinnest = Math.max(w, h) * zoomLook.thinnest
  const along = (start: number, length: number, whole: number) => {
    const long = Math.min(whole, Math.max(length, thinnest))
    return { start: Math.max(0, Math.min(whole - long, start + (length - long) / 2)), long }
  }
  const [across, down] = [along(x, w, size.w), along(y, h, size.h)]
  return { x: across.start, y: down.start, w: across.long, h: down.long }
}

function placed(
  nodes: readonly doom.Resolved[],
  layer: string,
  parent: Parameters<typeof doom.placeBox>[2],
): { readonly node: doom.Resolved; readonly at: ReturnType<typeof doom.placeBox> } | undefined {
  for (const node of nodes) {
    const at = doom.placeBox(node.id as doom.NodeId, node.box, parent)
    const found = node.id === layer ? { node, at } : placed(node.children, layer, at)
    if (found !== undefined) return found
  }
  return undefined
}

function strokeReach({ geometry, stroke, strokes }: doom.Resolved): number {
  if (stroke === null || strokes.length === 0 || stroke.sides !== undefined) return 0
  const { weight, align } = stroke
  if (geometry?.kind === "preset") return align === "inside" ? 0 : weight * (align === "outside" ? 4 : 2)
  if (geometry?.kind === "line" || geometry?.kind === "path" || align === "center") return weight / 2
  return align === "outside" ? weight : 0
}

function around(points: readonly { readonly x: number; readonly y: number }[], by: number): ScreenshotArea {
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)]
  const [x, y] = [Math.min(...xs) - by, Math.min(...ys) - by]
  return { x, y, w: Math.max(...xs) + by - x, h: Math.max(...ys) + by - y }
}

const cornersOf = ({ x, y, w, h }: ScreenshotArea) => [x, x + w].flatMap((x) => [y, y + h].map((y) => ({ x, y })))

const grown = ({ x, y, w, h }: ScreenshotArea, by: number) => ({ x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by })

function outlined(node: doom.Resolved): ScreenshotArea {
  const { fill, stroke } = doom.outlineOf(node)
  const drawn = node.geometry?.kind === "preset" ? [fill ?? "", ...stroke] : node.strokes.length > 0 ? stroke : []
  const points = drawn
    .flatMap((d) => doom.pathSegments(d))
    .flatMap((part) => (part.kind === "close" ? [] : part.kind === "cubic" ? [part.c1, part.c2, part.to] : [part.to]))
  return around([{ x: 0, y: 0 }, { x: node.box.w, y: node.box.h }, ...points], 0)
}

function shadowed({ geometry, fills, effects, box }: doom.Resolved): readonly ScreenshotArea[] {
  if (fills.length === 0 || geometry?.kind === "line") return []
  const chained = geometry?.kind === "path" || geometry?.kind === "preset"
  let from: ScreenshotArea = { x: 0, y: 0, w: box.w, h: box.h }
  return effects.flatMap((effect) => {
    if (effect.kind !== "dropShadow") return []
    const { x, y, w, h } = grown(from, Math.max(0, effect.spread) + effect.blur)
    const cast = { x: x + effect.x, y: y + effect.y, w, h }
    if (chained) from = around([from, cast].flatMap(cornersOf), 0)
    return [cast]
  })
}

function lineEnds({ geometry, stroke, strokes }: doom.Resolved): readonly ScreenshotArea[] {
  if (geometry?.kind !== "line") return []
  const heads =
    stroke === null || strokes.length === 0 ? [] : doom.placeArrowheads(geometry, stroke.weight, (point) => point)
  return [...heads.map(({ box }) => box), ...(geometry.label === undefined ? [] : [geometry.label])]
}

function worded({ text }: doom.Resolved): readonly ScreenshotArea[] {
  if (text === null || text.overflow === "clip") return []
  return text.lines.map((line) => {
    const free = { left: 0, justify: 0, center: (line.w - line.ink) / 2, right: line.w - line.ink }[line.align]
    const start = line.x + free
    const left = Math.min(start, line.label?.x ?? start)
    const em = Math.max(0, ...line.runs.map(({ size }) => size))
    const spare = Math.max(0, em * zoomLook.tall - line.h) / 2
    return { x: left, y: line.y - spare, w: start + line.ink - left, h: line.h + 2 * spare }
  })
}

function inkOf({ node, at }: NonNullable<ReturnType<typeof placed>>): ScreenshotArea {
  const { effects, clip, children } = node
  const flip = doom.artMatrix(doom.identityMatrix, { ...node.box, x: 0, y: 0, rotation: 0 })
  const art = [grown(outlined(node), strokeReach(node)), ...shadowed(node), ...lineEnds(node)]
    .flatMap(cornersOf)
    .map((corner) => doom.applyMatrix(flip, corner))
  const own = [...art, ...worded(node).flatMap(cornersOf)].map((corner) => doom.applyMatrix(at.matrix, corner))
  const mask = children.findIndex((child) => child.mask)
  const open = clip ? [] : children.filter((child, order) => child.mask || mask < 0 || order < mask)
  const inside = open.flatMap((child) =>
    cornersOf(inkOf({ node: child, at: doom.placeBox(child.id as doom.NodeId, child.box, at) })),
  )
  const soft = effects.map((effect) => (effect.kind === "layerBlur" ? effect.radius * zoomLook.soft : 0))
  return around([...own, ...inside], Math.max(0, ...soft))
}

function zoomedOn(
  zoom: NonNullable<ScreenshotView["zoom"]>,
  nodes: readonly doom.Resolved[],
  size: Size,
): ScreenshotArea | undefined {
  if (typeof zoom !== "string") return clamped(zoom, size)
  const found = placed(nodes, zoom, null)
  if (found === undefined) return undefined
  const { x, y, w, h } = inkOf(found)
  if (clamped({ x, y, w, h }, size) === undefined) return undefined
  const margin = Math.max(zoomLook.least, Math.max(w, h) * zoomLook.margin)
  return clamped({ x: x - margin, y: y - margin, w: w + 2 * margin, h: h + 2 * margin }, size)
}

export function areaOf(
  zoom: ScreenshotView["zoom"],
  nodes: readonly doom.Resolved[],
  size: Size,
): ScreenshotArea | undefined {
  if (zoom === undefined) return { x: 0, y: 0, ...size }
  const area = zoomedOn(zoom, nodes, size)
  return area === undefined ? undefined : thickened(area, size)
}

function stepOf(long: number, divisions: number): number {
  const power = 10 ** Math.floor(Math.log10(long / divisions))
  const off = (step: number) => Math.abs(Math.log(long / (step * power) / divisions))
  return power * gridLook.steps.reduce<number>((best, step) => (off(step) < off(best) ? step : best), 1)
}

function linesOf(start: number, length: number, step: number) {
  const first = Math.floor(start / step) + 1
  const count = Math.max(0, Math.ceil((start + length) / step) - first)
  return Array.from({ length: count }, (_, at) => Number(((first + at) * step).toFixed(6)))
}

export function layGrid(canvas: Canvas, area: ScreenshotArea): void {
  const context = canvas.getContext("2d")
  const { width, height } = canvas
  const long = Math.max(width, height)
  const text = Math.max(gridLook.leastText, Math.round(long * gridLook.text))
  const step = stepOf(Math.max(area.w, area.h), Math.min(gridLook.divisions, long / (text * gridLook.room)))
  const pad = Math.round(text / 4)
  const tall = text + 2 * pad
  const across = linesOf(area.x, area.w, step).map((value) => ({ value, at: ((value - area.x) * width) / area.w }))
  const down = linesOf(area.y, area.h, step).map((value) => ({ value, at: ((value - area.y) * height) / area.h }))
  context.setTransform(1, 0, 0, 1, 0, 0)
  const rule = (color: string, alpha: number, off: number) => {
    context.globalAlpha = alpha
    context.fillStyle = color
    for (const { at } of across) context.fillRect(Math.round(at) + off, 0, 1, height)
    for (const { at } of down) context.fillRect(0, Math.round(at) + off, width, 1)
  }
  rule("white", 0.5, 0)
  rule("black", 0.35, -1)
  context.font = numbersFont(text)
  context.textBaseline = "middle"
  const label = (value: number, x: number, y: number, wide: number) => {
    context.globalAlpha = 0.7
    context.fillStyle = "black"
    context.fillRect(x, y, wide, tall)
    context.globalAlpha = 1
    context.fillStyle = "white"
    context.fillText(String(value), x + pad, y + tall / 2)
  }
  const wideOf = (value: number) => Math.ceil(context.measureText(String(value)).width) + 2 * pad
  let free = 0
  for (const { value, at } of across) {
    const wide = wideOf(value)
    const start = at + wide > width ? at - wide : at
    if (start < free) continue
    label(value, start, 0, wide)
    free = start + wide
  }
  for (const { value, at } of down) if (at >= tall) label(value, 0, at + tall > height ? at - tall : at, wideOf(value))
  context.globalAlpha = 1
}
