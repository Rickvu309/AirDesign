import { propOf } from "./doom-walk.js"
import type { Doom } from "./doom.js"
import { type NodeId, readNodeId } from "./ids.js"
import type { Natural } from "./intent-draft.js"
import type { ProblemRules } from "./layout-problems.js"
import type { Measure } from "./measure.js"
import type { ImagePaint } from "./paint.js"
import { resolveSlide } from "./resolve-slide.js"
import type { Resolved } from "./resolved.js"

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
  slides: readonly NodeId[],
  measure: Measure,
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
  for (const slide of slides)
    if (doom.nodes.get(slide)?.type === "slide") for (const top of resolveSlide(doom, slide, measure)) judge(top, 1)
  return found
}
