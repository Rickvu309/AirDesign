import {
  ellipsePath,
  type Hex,
  multiplyMatrix,
  type Outline,
  ownsArt,
  type Resolved,
  type ResolvedEffect,
  roundedRectPath,
} from "@airdesign/doom"
import { type Brush, type Layer, setMatrix, type Sheets, type Tools } from "./brush.js"
import { tint } from "./fills.js"
import { by, type Matrix, zoomOf } from "./geometry.js"
import { hexOf } from "./hex.js"

export type Shadow = Extract<ResolvedEffect, { color: string }>

const away = 20_000

const boxy = ({ geometry }: Resolved) => geometry === null || geometry.kind === "rect" || geometry.kind === "ellipse"

const ruleOf = ({ geometry }: Resolved) =>
  geometry?.kind === "path" && geometry.fillRule === "evenodd" ? "evenodd" : "nonzero"

export const hasBody = ({ fills, geometry }: Resolved) =>
  fills.length > 0 && geometry?.kind !== "line" && !ownsArt(geometry)

export const shadowsOf = ({ effects }: Resolved, kind: Shadow["kind"]) =>
  effects.filter((effect): effect is Shadow => effect.kind === kind && effect.opacity > 0)

const pictured = ({ fills }: Resolved) => fills.length > 0 && fills.every(({ kind }) => kind === "image")

export function shadowsIn(node: Resolved, height: number) {
  const own = shadowsOf(node, "dropShadow")
  if (!hasBody(node)) return { under: [], traced: [...own, ...lifted(height)] }
  return pictured(node) ? { under: own, traced: lifted(height) } : { under: [...own, ...lifted(height)], traced: [] }
}

export const radiusOf = ({ effects }: Resolved, kind: "layerBlur" | "backgroundBlur") =>
  effects.reduce((most, effect) => (effect.kind === kind ? Math.max(most, effect.radius) : most), 0)

function lifted(height: number): Shadow[] {
  if (height <= 0) return []
  const strength = 1 - Math.exp(-height / 14)
  const color: Hex = hexOf([0, 0, 0])
  const cast = (y: number, blur: number, opacity: number): Shadow => ({
    kind: "dropShadow",
    color,
    opacity: opacity * strength,
    x: 0,
    y,
    blur,
    spread: 0,
  })
  return [cast(height * 0.55, height * 1.5, 0.2), cast(height * 0.12, height * 0.35, 0.12)]
}

function roundedMore(radius: number, spread: number): number {
  if (spread <= 0) return Math.max(0, radius + spread)
  const ratio = radius / spread
  return ratio >= 1 ? radius + spread : radius + spread * (1 + (ratio - 1) ** 3)
}

type Outgrown = { readonly d: string; readonly at: Matrix }

function outgrown(node: Resolved, outline: Outline, spread: number): Outgrown {
  const { w, h } = node.box
  if (!boxy(node)) return { d: outline.fill ?? roundedRectPath(w, h, node.radius), at: by(0, 0) }
  const [wide, tall] = [Math.max(0, w + 2 * spread), Math.max(0, h + 2 * spread)]
  const radius = node.radius.map((corner) => roundedMore(corner, spread)) as [number, number, number, number]
  return {
    d: node.geometry?.kind === "ellipse" ? ellipsePath(wide, tall) : roundedRectPath(wide, tall, radius),
    at: by(-spread, -spread),
  }
}

const rect = (x: number, y: number, w: number, h: number) =>
  `M${String(x)} ${String(y)}h${String(w)}v${String(h)}h${String(-w)}Z`

function castFrom(brush: Brush, { x, y, blur, color, opacity }: Shadow, matrix: Matrix) {
  const [a, b, c, d] = matrix
  brush.shadowColor = tint(color, opacity)
  brush.shadowBlur = blur * zoomOf(matrix)
  brush.shadowOffsetX = a * x + c * y + away
  brush.shadowOffsetY = b * x + d * y
}

export function shadower({ path }: Tools, { take, give }: Sheets) {
  function drops({ brush, region }: Layer, node: Resolved, outline: Outline, matrix: Matrix, under: readonly Shadow[]) {
    const cover = 1 - node.fills.reduce((clear, { opacity }) => clear * (1 - opacity), 1)
    for (const shadow of under.toReversed()) {
      const { d, at } = outgrown(node, outline, shadow.spread)
      brush.save()
      if (boxy(node)) {
        const { w, h } = node.box
        const reach = Math.max(Math.abs(shadow.x), Math.abs(shadow.y)) + Math.abs(shadow.spread) + shadow.blur * 2 + 4
        const own = outgrown(node, outline, 0)
        brush.clip(path(`${rect(-reach, -reach, w + 2 * reach, h + 2 * reach)}${own.d}`), "evenodd")
      }
      castFrom(brush, boxy(node) ? shadow : { ...shadow, opacity: shadow.opacity * cover }, matrix)
      setMatrix(brush, multiplyMatrix(by(-away, 0), multiplyMatrix(matrix, at)), region)
      brush.fillStyle = "black"
      brush.fill(path(d), ruleOf(node))
      brush.restore()
    }
  }

  function inners({ brush, region }: Layer, node: Resolved, outline: Outline, matrix: Matrix) {
    for (const shadow of shadowsOf(node, "innerShadow").toReversed()) {
      const { w, h } = node.box
      const hole = outgrown(node, outline, -shadow.spread)
      const reach = Math.max(Math.abs(shadow.x), Math.abs(shadow.y)) + shadow.blur * 2 + 4
      brush.save()
      brush.clip(path(outgrown(node, outline, 0).d), ruleOf(node))
      castFrom(brush, shadow, matrix)
      setMatrix(brush, multiplyMatrix(by(-away, 0), multiplyMatrix(matrix, hole.at)), region)
      brush.fillStyle = "black"
      brush.fill(path(`${rect(-reach, -reach, w + 2 * reach, h + 2 * reach)}${hole.d}`), "evenodd")
      brush.restore()
    }
  }

  function soften(from: Layer, spread: number): Layer {
    if (spread < 0.25) return from
    const least = 2 ** Math.max(0, Math.floor(Math.log2(spread / 4)))
    const { x, y, w, h } = from.region
    const small = take({ x: 0, y: 0, w: Math.ceil(w / least) + 2, h: Math.ceil(h / least) + 2 })
    const native = typeof small.brush.filter === "string"
    small.brush.imageSmoothingQuality = "high"
    if (native) small.brush.filter = `blur(${String(spread / least)}px)`
    small.brush.drawImage(from.sheet, 0, 0, w, h, 0, 0, w / least, h / least)
    if (native) small.brush.filter = "none"
    const blurred = native ? small : pressed(small, spread / least)
    const back = take({ x, y, w, h })
    back.brush.imageSmoothingQuality = "high"
    back.brush.drawImage(blurred.sheet, 0, 0, w / least, h / least, 0, 0, w, h)
    if (blurred !== small) give(blurred)
    give(small)
    give(from)
    return back
  }

  function pressed(from: Layer, spread: number): Layer {
    const steps = 12
    const total = take(from.region)
    for (let at = 0; at < steps; at++) {
      const angle = at * 2.399963
      const reach = spread * Math.sqrt(-2 * Math.log(1 - (at + 0.5) / steps))
      average(total, from, at, [Math.cos(angle) * reach, Math.sin(angle) * reach])
    }
    return total
  }

  return { drops, inners, soften }
}

export function halve({ brush, region: { w, h } }: Layer, { sheet }: Layer) {
  brush.save()
  brush.setTransform(1, 0, 0, 1, 0, 0)
  brush.globalAlpha = 0.5
  brush.drawImage(sheet, 0, 0, w, h, 0, 0, w, h)
  brush.restore()
}

function average({ brush, region: { w, h } }: Layer, { sheet }: Layer, at: number, [x, y] = [0, 0]) {
  const share = 1 / (at + 1)
  brush.save()
  brush.setTransform(1, 0, 0, 1, 0, 0)
  brush.globalAlpha = share
  if (at > 0) {
    brush.globalCompositeOperation = "destination-out"
    brush.fillStyle = "black"
    brush.fillRect(0, 0, w, h)
  }
  brush.globalCompositeOperation = "lighter"
  brush.drawImage(sheet, 0, 0, w, h, x, y, w, h)
  brush.restore()
}

export const shadowReach = (shadows: readonly Shadow[]) =>
  shadows.reduce(
    (most, { x, y, blur, spread }) =>
      Math.max(most, Math.max(Math.abs(x), Math.abs(y)) + Math.max(0, spread) + blur * 1.6),
    0,
  )
