import * as doom from "@airdesign/doom"
import { type Matrix, num } from "./content.js"
import { asciiString, type Ref, refText } from "./objects.js"
import type { Placed } from "./walk.js"

const web = /^(?:https?:|mailto:)/i

export function linkAnnotations(
  placed: readonly Placed[],
  link: (nodeId: string) => string | undefined,
  pages: ReadonlyMap<string, Ref>,
  page: Matrix,
): string[] {
  return placed.flatMap(({ node, matrix }) => {
    const target = link(node.id)
    if (target === undefined) return []
    const slide = pages.get(target)
    const action =
      slide !== undefined
        ? `/Dest [${refText(slide)} /Fit]`
        : web.test(target)
          ? `/A << /S /URI /URI ${asciiString(target)} >>`
          : null
    if (action === null) return []
    const { w, h } = node.box
    const corners = [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: 0, y: h },
      { x: w, y: h },
    ].map((corner) => doom.applyMatrix(page, doom.applyMatrix(matrix, corner)))
    const xs = corners.map(({ x }) => x)
    const ys = corners.map(({ y }) => y)
    const rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(num).join(" ")
    return [`<< /Type /Annot /Subtype /Link /Rect [${rect}] /Border [0 0 0] ${action} >>`]
  })
}
