import { type Box, type Doom, type Node, type NodeId, childrenOf, placeBox, propOf } from "@airdesign/doom"

import { counts } from "./tree/index.js"

export type Point = { readonly x: number; readonly y: number }

const facts = counts({ slack: 0.5 })

function outlineOf(mask: Node): readonly Point[] | undefined {
  const geometry = propOf(mask, "geometry")
  const box = propOf(mask, "box")
  if (geometry?.kind !== "path" || box === undefined || box.rotation !== 0) return undefined
  if (/[^MLZmlz\d\s.,eE+-]/.test(geometry.d) || /[mlz]/.test(geometry.d.replace(/e/g, ""))) return undefined
  const values = (geometry.d.match(/-?[\d.]+(?:e-?\d+)?/gi) ?? []).map(Number)
  const points = Array.from({ length: Math.floor(values.length / 2) }, (_, at) => ({
    x: box.x + values[at * 2]! * box.w,
    y: box.y + values[at * 2 + 1]! * box.h,
  }))
  return points.length >= 3 ? points : undefined
}

export function panelOutline(doom: Doom, panel: NodeId): readonly Point[] | undefined {
  const outlines = childrenOf(doom, panel)
    .filter((each) => propOf(each, "hidden") !== true && propOf(each, "mask") === true)
    .map(outlineOf)
  return outlines.length === 1 ? outlines[0] : undefined
}

function inside(outline: readonly Point[], { x, y }: Point): boolean {
  let held = false
  for (let at = 0, before = outline.length - 1; at < outline.length; before = at++) {
    const [a, b] = [outline[at]!, outline[before]!]
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) held = !held
  }
  if (held) return true
  return outline.some((a, at) => {
    const b = outline[(at + 1) % outline.length]!
    const [dx, dy] = [b.x - a.x, b.y - a.y]
    const along = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)))
    return Math.hypot(a.x + along * dx - x, a.y + along * dy - y) <= facts.slack
  })
}

export const cornersOf = (box: Box) => placeBox("" as NodeId, box, null)

export const holdsBox = (outline: readonly Point[], box: Box) =>
  cornersOf(box).corners.every((corner) => inside(outline, corner))

export function nearestFit(fits: (box: Box) => boolean, box: Box, reach: number, step = 1): Point | undefined {
  const [x0, y0] = [Math.round(box.x), Math.round(box.y)]
  let best: { readonly at: Point; readonly far: number } | undefined
  for (let ring = 1; ring * step <= reach && (best === undefined || ring * step <= best.far); ring++)
    for (let dx = -ring; dx <= ring; dx++)
      for (let dy = -ring; dy <= ring; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue
        const far = Math.hypot(dx, dy) * step
        if (best !== undefined && far >= best.far) continue
        const at = { x: x0 + dx * step, y: y0 + dy * step }
        if (fits({ ...box, ...at })) best = { at, far }
      }
  return best?.at
}
