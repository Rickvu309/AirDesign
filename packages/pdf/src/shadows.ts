import * as doom from "@airdesign/doom"
import { type Content, num } from "./content.js"
import { fades, opacityAt } from "./gradients.js"
import { type Grid, blur, emptyGrid, erode, fillPath, gray, like, shift } from "./raster.js"
import { pathOps } from "./svg-path.js"

type Shadow = Extract<doom.ResolvedEffect, { color: string }>
type Area = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const pixelsPerPx = 1.5
const largest = 4_000_000
const pixelsPerDeviation = 6
export const reachOf = (shadow: Shadow) => 3 * (shadow.blur / 2) + 2

function gridOver(area: Area, margin: number, deviation: number): Grid {
  const w = area.w + 2 * margin
  const h = area.h + 2 * margin
  const steps = deviation > 0 ? pixelsPerDeviation / deviation : pixelsPerPx
  const scale = Math.min(pixelsPerPx, steps, Math.sqrt(largest / Math.max(1, w * h)))
  return emptyGrid(area.x - margin, area.y - margin, w, h, scale)
}

function paintTint(content: Content, grid: Grid, color: doom.Hex, opacity: number): void {
  const name = content.resources.tint(grid.width, grid.height, color, gray(grid, opacity))
  const w = grid.width / grid.scale
  const h = grid.height / grid.scale
  content.saved(() => content.transform([w, 0, 0, -h, grid.x, grid.y + h]).op(`${name} Do`))
}

const bigRect = (area: Area, reach: number) =>
  `${num(area.x - reach)} ${num(area.y - reach)} ${num(area.w + 2 * reach)} ${num(area.h + 2 * reach)} re`

function grownRadius(radius: number, spread: number): number {
  if (spread <= 0) return Math.max(0, radius + spread)
  const ratio = radius / spread
  return ratio >= 1 ? radius + spread : radius + spread * (1 + (ratio - 1) ** 3)
}

function boxOps(
  node: doom.Resolved,
  grow: number,
  inset: boolean,
  dx: number,
  dy: number,
): { ops: string; area: Area } {
  const { w, h } = node.box
  const area = { x: dx - grow, y: dy - grow, w: Math.max(0, w + 2 * grow), h: Math.max(0, h + 2 * grow) }
  if (area.w === 0 || area.h === 0) return { ops: "", area }
  const radius = node.radius.map((corner) =>
    inset ? Math.max(0, corner + grow) : grownRadius(corner, grow),
  ) as unknown as readonly [number, number, number, number]
  const d =
    node.geometry?.kind === "ellipse" ? doom.ellipsePath(area.w, area.h) : doom.roundedRectPath(area.w, area.h, radius)
  return { ops: moved(pathOps(d), area.x, area.y), area }
}

function moved(ops: string, dx: number, dy: number): string {
  if (dx === 0 && dy === 0) return ops
  const out: string[] = []
  let stack: string[] = []
  for (const token of ops.split(" ")) {
    if (token === "m" || token === "l" || token === "c") {
      out.push(...stack.map((value, at) => num(Number(value) + (at % 2 === 0 ? dx : dy))), token)
      stack = []
    } else if (token === "h") out.push(token)
    else stack.push(token)
  }
  return out.join(" ")
}

function paintBoxShadows(content: Content, node: doom.Resolved, shadows: readonly Shadow[], body: () => void) {
  const { w, h } = node.box
  const border = boxOps(node, 0, false, 0, 0)
  const drops = shadows.filter((shadow) => shadow.kind === "dropShadow").toReversed()
  const insets = shadows.filter((shadow) => shadow.kind === "innerShadow").toReversed()
  for (const shadow of drops) {
    const shape = boxOps(node, shadow.spread, false, shadow.x, shadow.y)
    if (shape.ops === "") continue
    const reach = Math.max(Math.abs(shadow.x), Math.abs(shadow.y)) + Math.abs(shadow.spread) + reachOf(shadow)
    content.saved(() => {
      content.op(`${bigRect(border.area, reach)} ${border.ops} W* n`)
      if (shadow.blur === 0) {
        content.alpha(shadow.opacity).fillColor(shadow.color).op(`${shape.ops} f`)
        return
      }
      const grid = gridOver(shape.area, reachOf(shadow), shadow.blur / 2)
      fillPath(grid, shape.ops)
      paintTint(content, blur(grid, shadow.blur / 2), shadow.color, shadow.opacity)
    })
  }
  body()
  for (const shadow of insets) {
    const hole = boxOps(node, -shadow.spread, true, shadow.x, shadow.y)
    content.saved(() => {
      content.op(`${border.ops} W n`)
      if (shadow.blur === 0) {
        content
          .alpha(shadow.opacity)
          .fillColor(shadow.color)
          .op(`${bigRect(border.area, 1)} ${hole.ops} f*`)
        return
      }
      const grid = gridOver({ x: 0, y: 0, w, h }, reachOf(shadow), shadow.blur / 2)
      if (hole.ops !== "") fillPath(grid, hole.ops)
      const open = like(
        grid,
        grid.data.map((value) => 1 - value),
      )
      paintTint(content, blur(open, shadow.blur / 2, 1), shadow.color, shadow.opacity)
    })
  }
}

function coverOf(node: doom.Resolved, source: Grid): Float32Array {
  const { w, h } = node.box
  const paints = node.fills.map((paint) => {
    const stop = fades(paint) ? opacityAt(paint, w, h) : () => 1
    return (x: number, y: number) => 1 - paint.opacity * stop(x, y)
  })
  return source.data.map((_, at) => {
    const x = source.x + ((at % source.width) + 0.5) / source.scale
    const y = source.y + (Math.floor(at / source.width) + 0.5) / source.scale
    return 1 - paints.reduce((clear, paint) => clear * paint(x, y), 1)
  })
}

function paintOutlineShadows(content: Content, node: doom.Resolved, shadows: readonly Shadow[], body: () => void) {
  const { w, h } = node.box
  const ops = pathOps(doom.outlineOf(node).fill ?? doom.roundedRectPath(w, h, node.radius))
  const alpha = 1 - node.fills.reduce((clear, paint) => clear * (1 - paint.opacity), 1)
  const drops = shadows.filter((shadow) => shadow.kind === "dropShadow")
  const inners = shadows.filter((shadow) => shadow.kind === "innerShadow")
  const reach = drops.reduce(
    (sum, shadow) => sum + Math.max(Math.abs(shadow.x), Math.abs(shadow.y)) + reachOf(shadow),
    2,
  )
  const clipToBox = `0 0 ${num(w)} ${num(h)} re W n`
  const only = drops.length === 1 && inners.length === 0 ? drops[0] : undefined
  const fading = node.fills.some(fades)
  if (only !== undefined && only.blur === 0 && !fading) {
    content.saved(() =>
      content
        .transform([1, 0, 0, 1, only.x, only.y])
        .op(clipToBox)
        .alpha(only.opacity * alpha)
        .fillColor(only.color)
        .op(`${ops} f`),
    )
    body()
    return
  }
  const source = gridOver({ x: 0, y: 0, w, h }, reach, Math.min(...shadows.map((shadow) => shadow.blur / 2)))
  const inBox = like(source)
  fillPath(inBox, `0 0 m ${num(w)} 0 l ${num(w)} ${num(h)} l 0 ${num(h)} l h`)
  const cover = fading ? coverOf(node, source) : undefined
  fillPath(source, ops, cover === undefined ? alpha : 1)
  source.data.forEach((value, at) => (source.data[at] = value * inBox.data[at]! * (cover?.[at] ?? 1)))
  const shades = inners.map((shadow) => {
    const soft = blur(erode(shift(source, shadow.x, shadow.y), shadow.spread), shadow.blur / 2)
    return {
      shadow,
      edge: like(
        source,
        soft.data.map((value, at) => Math.max(0, (cover?.[at] ?? alpha) - value)),
      ),
    }
  })
  const whole = like(source, Float32Array.from(source.data))
  for (const { shadow, edge } of shades)
    whole.data.forEach((value, at) => {
      const shade = shadow.opacity * Math.min(edge.data[at]!, source.data[at]!)
      whole.data[at] = shade + value * (1 - shade)
    })
  const layers: { shadow: Shadow; grid: Grid }[] = []
  for (const shadow of drops) {
    const cast = blur(shift(whole, shadow.x, shadow.y), shadow.blur / 2)
    layers.push({ shadow, grid: cast })
    whole.data.forEach((value, at) => {
      const shade = shadow.opacity * cast.data[at]!
      whole.data[at] = value + shade * (1 - value)
    })
  }
  for (const { shadow, grid } of layers.toReversed()) paintTint(content, grid, shadow.color, shadow.opacity)
  body()
  for (const { shadow, edge } of shades)
    content.saved(() => {
      content.op(`${clipToBox} ${ops} W n`)
      paintTint(content, edge, shadow.color, shadow.opacity)
    })
}

export function paintBodyWithShadows(content: Content, node: doom.Resolved, body: () => void): void {
  const shadows = node.effects.filter((effect): effect is Shadow => "color" in effect)
  const { geometry } = node
  const painted = node.fills.length > 0 && geometry?.kind !== "line" && !doom.ownsArt(geometry)
  if (shadows.length === 0 || !painted) {
    body()
    return
  }
  const boxy = geometry === null || geometry.kind === "rect" || geometry.kind === "ellipse"
  if (boxy) paintBoxShadows(content, node, shadows, body)
  else paintOutlineShadows(content, node, shadows, body)
}
