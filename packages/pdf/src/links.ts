import * as doom from "@airdesign/doom"
import { type Matrix, num } from "./content.js"
import { asciiString, type Ref, refText } from "./objects.js"
import { runLinks } from "./text.js"
import type { Placed } from "./walk.js"

const web = /^(?:https?:|mailto:)/i

export function linkAnnotations(
  placed: readonly Placed[],
  link: (nodeId: string) => string | undefined,
  pages: ReadonlyMap<string, Ref>,
  page: Matrix,
): string[] {
  const boxes = placed.flatMap(({ node, matrix }) => {
    const whole = link(node.id)
    return [
      ...(whole === undefined ? [] : [{ target: whole, x: 0, y: 0, w: node.box.w, h: node.box.h, matrix }]),
      ...runLinks(node).map((box) => ({ ...box, matrix })),
    ]
  })
  return boxes.flatMap(({ target, x, y, w, h, matrix }) => {
    const slide = pages.get(target)
    const action =
      slide !== undefined
        ? `/Dest [${refText(slide)} /Fit]`
        : web.test(target)
          ? `/A << /S /URI /URI ${asciiString(target)} >>`
          : null
    if (action === null) return []
    const corners = [
      { x, y },
      { x: x + w, y },
      { x, y: y + h },
      { x: x + w, y: y + h },
    ].map((corner) => doom.applyMatrix(page, doom.applyMatrix(matrix, corner)))
    const xs = corners.map((corner) => corner.x)
    const ys = corners.map((corner) => corner.y)
    const rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(num).join(" ")
    return [`<< /Type /Annot /Subtype /Link /Rect [${rect}] /Border [0 0 0] ${action} >>`]
  })
}
