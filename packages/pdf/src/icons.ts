import type * as doom from "@airdesign/doom"
import type { Content } from "./content.js"
import { iconTint } from "./library.js"
import { paintSvg } from "./svg-art.js"

const lineView = 24

export function paintIcon(content: Content, node: doom.Resolved): void {
  if (node.geometry?.kind !== "icon") return
  const tint = iconTint(node)
  const art = content.resources.library.icon(node.geometry.name, tint)
  if (art === null) return
  const { w, h } = node.box
  const paint = node.strokes[0]
  const opacity = paint?.kind === "solid" ? paint.opacity : 1
  if (art.kind === "pack") {
    paintSvg(content, art, w, h, tint === undefined ? {} : { fill: tint }, opacity)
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
