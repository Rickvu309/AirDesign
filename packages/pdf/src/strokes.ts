import * as doom from "@airdesign/doom"
import { type Content, type Matrix, num } from "./content.js"
import { paintGradientStroke } from "./gradients.js"
import { circleOps, paintArrowheads } from "./markers.js"
import { pathOps } from "./svg-path.js"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const rectOps = ({ x, y, w, h }: Box) => `${num(x)} ${num(y)} ${num(w)} ${num(h)} re`

function paintSides(
  content: Content,
  sides: Partial<doom.Sides>,
  color: doom.Hex,
  opacity: number,
  w: number,
  h: number,
) {
  const bars = [
    sides.t ? { x: 0, y: 0, w, h: sides.t } : null,
    sides.b ? { x: 0, y: h - sides.b, w, h: sides.b } : null,
    sides.l ? { x: 0, y: 0, w: sides.l, h } : null,
    sides.r ? { x: w - sides.r, y: 0, w: sides.r, h } : null,
  ]
  for (const bar of bars)
    if (bar !== null)
      content.saved(() =>
        content
          .alpha(opacity)
          .fillColor(color)
          .op(`${rectOps(bar)} f`),
      )
}

function shaftHoles(node: doom.Resolved, stroke: doom.StrokeStyle): string | null {
  const { geometry } = node
  if (geometry?.kind !== "line") return null
  const plate = geometry.label
  const rings = geometry.arrows.some(doom.isCardinality)
    ? doom
        .placeArrowheads(geometry, stroke.weight, (point) => point, true)
        .flatMap(({ ring }) => (ring === undefined ? [] : [ring]))
    : []
  if (plate === undefined && rings.length === 0) return null
  const reach = stroke.weight * 4
  const left = Math.min(0, plate?.x ?? 0) - reach
  const top = Math.min(0, plate?.y ?? 0) - reach
  const right = Math.max(node.box.w, plate === undefined ? 0 : plate.x + plate.w) + reach
  const bottom = Math.max(node.box.h, plate === undefined ? 0 : plate.y + plate.h) + reach
  return [
    rectOps({ x: left, y: top, w: right - left, h: bottom - top }),
    ...(plate === undefined ? [] : [rectOps(plate)]),
    ...rings.map(({ center, radius }) => circleOps(center, radius)),
  ].join(" ")
}

export function paintStrokes(content: Content, node: doom.Resolved, outline: doom.Outline, matrix: Matrix): void {
  const { stroke, strokes: paints, geometry } = node
  const { w, h } = node.box
  if (stroke === null || paints.length === 0 || doom.ownsArt(geometry)) return
  const first = paints[0]
  if (stroke.sides !== undefined && first?.kind === "solid") {
    paintSides(content, stroke.sides, first.color, first.opacity, w, h)
    return
  }
  const open = geometry?.kind === "line" || geometry?.kind === "path"
  const align = open ? "center" : stroke.align
  const weight = align === "center" ? stroke.weight : stroke.weight * 2
  const arrows = geometry?.kind === "line" ? geometry.arrows : (["none", "none"] as const)
  const round = open || stroke.dash === "dot"
  const cap = round ? (arrows.includes("triangle") && stroke.dash !== "dot" ? 0 : 1) : 0
  const style = `${num(weight)} w ${String(cap)} J ${round ? "1 j" : "0 j 4 M"} [${doom.strokeDash(stroke).map(num).join(" ")}] 0 d`
  const shape = pathOps(outline.fill ?? outline.stroke[0] ?? "")
  const holes = shaftHoles(node, stroke)
  const reach = stroke.weight * 2
  content.saved(() => {
    if (holes !== null) content.op(`${holes} W* n`)
    else if (align === "inside") content.op(`${shape} W n`)
    else if (align === "outside")
      content.op(`${rectOps({ x: -reach, y: -reach, w: w + 2 * reach, h: h + 2 * reach })} ${shape} W* n`)
    content.op(style)
    for (const paint of paints) {
      if (paint.kind === "gradient")
        for (const d of outline.stroke) paintGradientStroke(content, paint, d, style, weight, matrix)
      if (paint.kind !== "solid") continue
      for (const d of outline.stroke)
        content.saved(() =>
          content
            .alpha(1, paint.opacity)
            .strokeColor(paint.color)
            .op(`${pathOps(d)} S`),
        )
    }
  })
  if (geometry?.kind === "line" && first?.kind === "solid")
    paintArrowheads(content, geometry, stroke.weight, first.color)
}
