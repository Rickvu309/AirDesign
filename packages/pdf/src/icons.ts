import type * as doom from "@airdesign/doom"
import { boxArea, type Content, type Matrix } from "./content.js"
import { paintSvg } from "./svg-art.js"

const lineView = 24

export function iconTint(node: doom.Resolved): doom.Hex | undefined {
  const paint = node.strokes[0]
  return paint?.kind === "solid" ? paint.color : undefined
}

export function paintIcon(
  content: Content,
  node: doom.Resolved,
  geometry: { readonly name: string },
  matrix: Matrix,
): void {
  const tint = iconTint(node)
  const art = content.resources.library.icon(geometry.name, tint)
  if (art === null) return
  const { w, h } = node.box
  const paint = node.strokes[0]
  const opacity = paint?.kind === "solid" ? paint.opacity : 1
  if (art.kind === "pack") {
    paintSvg(content, art, w, h, {}, opacity, boxArea(w, h, matrix))
    return
  }
  if (tint === undefined) return
  const weight = ((node.stroke?.weight ?? 2) * lineView) / Math.max(1, Math.min(w, h))
  paintSvg(content, art, w, h, {
    fill: "none",
    stroke: tint,
    color: tint,
    strokeOpacity: String(opacity),
    strokeWidth: String(weight),
    strokeLinecap: "round",
    strokeLinejoin: "round",
  })
}
