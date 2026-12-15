import * as doom from "@airdesign/doom"
import type { Content } from "./content.js"
import { paintGradientFill } from "./gradients.js"
import { paintImage } from "./pictures.js"
import { pathOps } from "./svg-path.js"

type Paint = doom.ResolvedPaint

export function paintFills(content: Content, paints: readonly Paint[], shape: string, w: number, h: number): void {
  for (const paint of paints) {
    if (paint.kind === "image") paintImage(content, paint, w, h, shape)
    if (paint.kind === "gradient") paintGradientFill(content, paint, shape, w, h)
    if (paint.kind !== "solid") continue
    content.saved(() => content.alpha(paint.opacity).fillColor(paint.color).op(`${shape} f`))
  }
}

export function paintBody(content: Content, node: doom.Resolved, outline: doom.Outline): void {
  const { geometry, fills } = node
  const { w, h } = node.box
  if (fills.length === 0 || geometry?.kind === "line" || doom.ownsArt(geometry)) return
  const only = fills.length === 1 ? fills[0] : undefined
  if (geometry?.kind === "path" && only?.kind === "solid") {
    const seam = geometry.fillStroke === true && node.opacity === 1 && only.opacity === 1
    const rule = geometry.fillRule === "evenodd" ? "*" : ""
    const shape = pathOps(geometry.d)
    content.saved(() => {
      if (!seam) content.op(`0 0 ${String(w)} ${String(h)} re W n`)
      content.alpha(only.opacity).fillColor(only.color)
      if (seam) content.strokeColor(only.color).op(`2 w 1 j ${shape} B${rule}`)
      else content.op(`${shape} f${rule}`)
    })
    return
  }
  paintFills(content, fills, pathOps(outline.fill ?? doom.roundedRectPath(w, h, [0, 0, 0, 0])), w, h)
}
