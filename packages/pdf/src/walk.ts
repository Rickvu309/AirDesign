import * as doom from "@airdesign/doom"
import { type Area, type Content, type Matrix, strokedArea } from "./content.js"
import { paintBody } from "./fills.js"
import type { EmbeddedFont } from "./fonts.js"
import { opsBounds } from "./gradients.js"
import { paintKind } from "./kind-paint.js"
import { paintBodyWithShadows } from "./shadows.js"
import { paintStrokes } from "./strokes.js"
import { pathOps } from "./svg-path.js"
import { paintText } from "./text.js"

type Resolved = doom.Resolved

export type Placed = { readonly node: Resolved; readonly matrix: Matrix }

type Walk = {
  readonly content: Content
  readonly matrix: Matrix
  readonly placed: Placed[]
  readonly fonts: ReadonlyMap<string, EmbeddedFont>
}

export const multiply = ([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix => [
  a * g + c * h,
  b * g + d * h,
  a * i + c * j,
  b * i + d * j,
  a * k + c * l + e,
  b * k + d * l + f,
]

export const unflipped = (box: Resolved["box"]): Resolved["box"] => ({ ...box, flipH: false, flipV: false })

const silhouette = (node: Resolved) =>
  pathOps(doom.outlineOf(node).fill ?? doom.roundedRectPath(node.box.w, node.box.h, node.radius))

function paintedArea(node: Resolved, outline: doom.Outline, matrix: Matrix): Area | undefined {
  const { box, geometry, stroke } = node
  const reaches = node.children.length > 0 || node.text !== null || node.effects.length > 0
  if (reaches || geometry?.kind === "line" || doom.ownsArt(geometry)) return undefined
  const paths = [doom.roundedRectPath(box.w, box.h, [0, 0, 0, 0]), outline.fill ?? "", ...outline.stroke]
  const { x, y, w, h } = opsBounds(paths.map(pathOps).join(" "))!
  const left = box.flipH ? box.w - x - w : x
  const top = box.flipV ? box.h - y - h : y
  return strokedArea({ x: left, y: top, w, h }, stroke?.weight ?? 0, matrix)
}

function paintNode(walk: Walk, node: Resolved): void {
  const { content, matrix } = walk
  const box = node.box
  const turn = doom.artMatrix(doom.identityMatrix, unflipped(box))
  const flip = doom.artMatrix(doom.identityMatrix, { ...box, x: 0, y: 0, rotation: 0 })
  const turned = multiply(matrix, turn)
  walk.placed.push({ node, matrix: turned })
  const outline = doom.outlineOf(node)
  const art = multiply(turned, flip)
  const paint = (into: Content) => {
    into.saved(() => {
      into.transform(flip)
      paintBodyWithShadows(into, node, () => paintBody(into, node, outline))
      paintStrokes(into, node, outline, art)
      paintKind(into, node, art)
    })
    paintText(into, node, walk.fonts)
    if (node.children.length === 0) return
    const shift =
      box.fit === undefined ? doom.identityMatrix : ([1, 0, 0, 1, -box.fit.origin.x, -box.fit.origin.y] as const)
    into.saved(() => {
      if (node.clip) {
        const round =
          node.geometry?.kind === "ellipse"
            ? doom.ellipsePath(box.w, box.h)
            : doom.roundedRectPath(box.w, box.h, node.radius)
        into.op(`${pathOps(round)} W n`)
      }
      into.transform(shift)
      paintNodes({ ...walk, content: into, matrix: multiply(turned, shift) }, node.children)
    })
  }
  content.saved(() => {
    content.transform(turn)
    if (node.opacity === 1) paint(content)
    else content.group(node.opacity, paint, paintedArea(node, outline, turned))
  })
}

function paintJoined(walk: Walk, step: Extract<doom.FadeStep, { kind: "joined" }>): void {
  const { content } = walk
  content.saved(() => {
    content.transform(doom.artMatrix(doom.identityMatrix, step.first.box))
    for (const level of step.levels)
      content.group(level.opacity, (inner) => {
        for (const { d, fill } of level.pieces)
          inner
            .fillColor(fill)
            .strokeColor(fill)
            .op(`2 w 1 j ${pathOps(d)} B`)
      })
  })
  for (const node of step.rest) paintNode(walk, node)
}

function paintRun(walk: Walk, nodes: readonly Resolved[]): void {
  for (const step of doom.pathFadeSteps(nodes))
    if (step.kind === "node") paintNode(walk, step.node)
    else paintJoined(walk, step)
}

function reveal(mask: Resolved): number {
  return Math.min(1, Math.max(0, mask.opacity * (mask.fills[0]?.opacity ?? 1)))
}

export function paintNodes(walk: Walk, nodes: readonly Resolved[]): void {
  const runs: { mask: Resolved | null; nodes: Resolved[] }[] = []
  let mask: Resolved | null = null
  for (const node of nodes) {
    if (node.mask) mask = node
    else if (runs.at(-1)?.mask === mask) runs.at(-1)!.nodes.push(node)
    else runs.push({ mask, nodes: [node] })
  }
  for (const run of runs) {
    const shown = run.mask
    if (shown === null) {
      paintRun(walk, run.nodes)
      continue
    }
    const through = reveal(shown)
    if (through === 0) continue
    const art = doom.artMatrix(doom.identityMatrix, shown.box)
    walk.content.saved(() => {
      walk.content
        .transform(art)
        .op(`${silhouette(shown)} W n`)
        .transform(doom.invertMatrix(art))
      if (through === 1) paintRun(walk, run.nodes)
      else walk.content.group(through, (inner) => paintRun({ ...walk, content: inner }, run.nodes))
    })
  }
}
