import * as doom from "@airdesign/doom"
import type { Content, Matrix } from "./content.js"
import { paintBody } from "./fills.js"
import { paintIcon } from "./icons.js"
import { paintStrokes } from "./strokes.js"
import { pathOps } from "./svg-path.js"

type Resolved = doom.Resolved

export type Placed = { readonly node: Resolved; readonly matrix: Matrix }

type Walk = { readonly content: Content; readonly matrix: Matrix; readonly placed: Placed[] }

const multiply = ([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix => [
  a * g + c * h,
  b * g + d * h,
  a * i + c * j,
  b * i + d * j,
  a * k + c * l + e,
  b * k + d * l + f,
]

const unflipped = (box: Resolved["box"]) => ({ ...box, flipH: false, flipV: false })

const silhouette = (node: Resolved) =>
  pathOps(doom.outlineOf(node).fill ?? doom.roundedRectPath(node.box.w, node.box.h, node.radius))

function paintNode(walk: Walk, node: Resolved): void {
  const { content, matrix } = walk
  const box = node.box
  const turn = doom.artMatrix(doom.identityMatrix, unflipped(box))
  const flip = doom.artMatrix(doom.identityMatrix, { ...box, x: 0, y: 0, rotation: 0 })
  walk.placed.push({ node, matrix: multiply(matrix, doom.artMatrix(doom.identityMatrix, box)) })
  const paint = (into: Content) => {
    into.saved(() => {
      into.transform(flip)
      const outline = doom.outlineOf(node)
      paintBody(into, node, outline)
      paintStrokes(into, node, outline)
      paintIcon(into, node)
    })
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
      paintNodes({ ...walk, content: into, matrix: multiply(multiply(matrix, turn), shift) }, node.children)
    })
  }
  content.saved(() => {
    content.transform(turn)
    if (node.opacity === 1) paint(content)
    else content.group(node.opacity, paint)
  })
}

export function paintNodes(walk: Walk, nodes: readonly Resolved[]): void {
  let masked = false
  for (const node of nodes) {
    if (node.mask) {
      if (masked) walk.content.op("Q")
      masked = true
      const art = doom.artMatrix(doom.identityMatrix, node.box)
      walk.content
        .op("q")
        .transform(art)
        .op(`${silhouette(node)} W n`)
        .transform(doom.invertMatrix(art))
      continue
    }
    paintNode(walk, node)
  }
  if (masked) walk.content.op("Q")
}
