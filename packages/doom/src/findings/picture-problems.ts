import { propOf } from "../model/doom-walk.js"
import type { Doom } from "../model/doom.js"
import { type NodeId, readNodeId } from "../model/ids.js"
import type { Natural } from "../model/picture-crop.js"
import type { ProblemRules } from "./layout-problems.js"
import type { ImagePaint } from "../model/paint.js"
import type { Resolved } from "../model/resolved.js"

export type PictureProblem = { readonly node: NodeId } & (
  | { readonly code: "missing-image" }
  | { readonly code: "low-resolution"; readonly scale: number; readonly max: number }
)

const whole = { w: 1, h: 1 }

function scaleOf({ fit, crop }: ImagePaint, natural: Natural, box: Resolved["box"]): number {
  if (fit === "tile") return 1
  const shown = fit === "crop" ? (crop ?? whole) : whole
  const across = box.w / (natural.width * shown.w)
  const down = box.h / (natural.height * shown.h)
  return fit === "fit" ? Math.min(across, down) : Math.max(across, down)
}

export function pictureProblems(
  doom: Doom,
  laid: ReadonlyMap<NodeId, readonly Resolved[]>,
  pictures: ReadonlyMap<string, Natural>,
  { imageScale }: ProblemRules,
): readonly PictureProblem[] {
  const found: PictureProblem[] = []
  const judge = (node: Resolved, faded: number) => {
    const alpha = faded * node.opacity
    const id = readNodeId(node.id)
    if (alpha <= 0) return
    const images = node.fills.flatMap((paint) => (paint.kind === "image" && paint.opacity > 0 ? [paint] : []))
    if (id !== undefined && images.length === 0 && propOf(doom.nodes.get(id), "role") === "picture")
      found.push({ code: "missing-image", node: id })
    const scales = images.flatMap((paint) => {
      const natural = pictures.get(paint.asset)
      return natural === undefined || natural.vector === true ? [] : [scaleOf(paint, natural, node.box)]
    })
    const scale = Math.max(0, ...scales)
    if (id !== undefined && imageScale !== undefined && scale > imageScale)
      found.push({ code: "low-resolution", node: id, scale: Math.round(scale * 100) / 100, max: imageScale })
    for (const child of node.children) judge(child, alpha)
  }
  for (const layers of laid.values()) for (const top of layers) judge(top, 1)
  return found
}
