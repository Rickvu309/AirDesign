import { propOf } from "../model/index.js"
import type { Doom } from "../model/index.js"
import { type NodeId, readNodeId } from "../model/index.js"
import type { Natural } from "../model/index.js"
import type { ProblemRules } from "./layout-problems.js"
import type { ImagePaint } from "../model/index.js"
import type { Resolved } from "../model/index.js"

export type PictureProblem = { readonly node: NodeId } & (
  | { readonly code: "missing-image"; readonly unreadable?: true }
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
  unreadable: ReadonlySet<string> = new Set(),
): readonly PictureProblem[] {
  const found: PictureProblem[] = []
  const judge = (node: Resolved, faded: number) => {
    const alpha = faded * node.opacity
    const id = readNodeId(node.id)
    if (alpha <= 0) return
    const images = node.fills.flatMap((paint) => (paint.kind === "image" && paint.opacity > 0 ? [paint] : []))
    if (id !== undefined && images.length === 0 && propOf(doom.nodes.get(id), "role") === "picture")
      found.push({ code: "missing-image", node: id })
    if (id !== undefined && images.some((paint) => unreadable.has(paint.asset)))
      found.push({ code: "missing-image", node: id, unreadable: true })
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
