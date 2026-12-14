import {
  type Box,
  type Doom,
  type Node,
  type NodeId,
  childrenOf,
  descendantsOf,
  placeBox,
  propOf,
} from "@airdesign/doom"

import { counts } from "./tree/index.js"

export type SoundProblem = { readonly node: NodeId; readonly code: "sound-cut"; readonly says: string }

type Point = { readonly x: number; readonly y: number }

const facts = counts({ slack: 0.5, nearest: 0 })
const breakOut = "insert it on the slide above the panels to cross the border."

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

const cornersOf = (box: Box) => placeBox("" as NodeId, box, null)

const holds = (outline: readonly Point[], box: Box) => cornersOf(box).corners.every((corner) => inside(outline, corner))

function clear(covers: readonly Box[], box: Box): boolean {
  const { bounds } = cornersOf(box)
  return covers.every((cover) => {
    const over = cornersOf(cover).bounds
    return (
      bounds.right <= over.left || over.right <= bounds.left || bounds.bottom <= over.top || over.bottom <= bounds.top
    )
  })
}

function nearestFit(fits: (box: Box) => boolean, box: Box, reach: number): Point | undefined {
  const [x0, y0] = [Math.round(box.x), Math.round(box.y)]
  let best: { readonly at: Point; readonly far: number } | undefined
  for (let ring = 1; ring <= reach && (best === undefined || ring <= best.far); ring++)
    for (let dx = -ring; dx <= ring; dx++)
      for (let dy = -ring; dy <= ring; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue
        const far = Math.hypot(dx, dy)
        if (best !== undefined && far >= best.far) continue
        const at = { x: x0 + dx, y: y0 + dy }
        if (fits({ ...box, ...at })) best = { at, far }
      }
  return best?.at
}

function cut(doom: Doom, node: Node): SoundProblem | undefined {
  const parent = propOf(node, "parent")
  const box = propOf(node, "box")
  const room = parent ? propOf(doom.nodes.get(parent.id), "box") : undefined
  if (!parent || box === undefined || room === undefined) return undefined
  const siblings = childrenOf(doom, parent.id).filter((each) => propOf(each, "hidden") !== true)
  const outlines = siblings.filter((each) => propOf(each, "mask") === true).map(outlineOf)
  const outline = outlines.length === 1 ? outlines[facts.nearest] : undefined
  const covers = siblings
    .slice(siblings.findIndex(({ id }) => id === node.id) + 1)
    .filter((each) => propOf(each, "origin")?.block === "balloon")
    .flatMap((each) => propOf(each, "box") ?? [])
  const fits = (at: Box) => (outline === undefined || holds(outline, at)) && clear(covers, at)
  if (fits(box)) return undefined
  const fit = nearestFit(fits, box, Math.ceil(Math.max(room.w, room.h)))
  const where = fit && `Move it to x ${String(fit.x)}, y ${String(fit.y)}`
  const says =
    outline !== undefined && !holds(outline, box)
      ? where
        ? `Its panel's outline cuts the letters. ${where} to keep it inside, or ${breakOut}`
        : `Its panel's outline cuts the letters, and no place inside holds this box. Make it smaller, or ${breakOut}`
      : where
        ? `A balloon covers the letters. ${where} to keep it clear, or move the balloon.`
        : `A balloon covers the letters, and no place in the panel clears it. Make it smaller, or move the balloon.`
  return { node: node.id, code: "sound-cut", says }
}

export function soundProblems(doom: Doom, slides: readonly NodeId[]): readonly SoundProblem[] {
  return slides.flatMap((slide) =>
    descendantsOf(doom, slide)
      .filter((node) => propOf(node, "origin")?.block === "sound-effect" && propOf(node, "hidden") !== true)
      .flatMap((node) => cut(doom, node) ?? []),
  )
}
