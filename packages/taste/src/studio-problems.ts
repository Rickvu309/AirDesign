import { type Doom, type Node, descendantsOf, propOf } from "@airdesign/doom"

import { BlockPropertyError, counts, fixedFacts, quote } from "./tree/index.js"
import { type FigureProblem as Found, readStudio, studioRead } from "./families/figures/index.js"

type Said = { readonly code: Found["code"]; readonly says: string }
type Size = { readonly w: number; readonly h: number }
type Read = ReturnType<typeof studioRead>
type StudioView = Read["view"]

const room = counts({ small: 0.03, aim: 0.05, percent: 100, dot: 8, fill: 0.5, tenth: 10 })
const kept = new Map<string, Read>()

function readOf(raw: Readonly<Record<string, unknown>>): Read | undefined {
  const key = JSON.stringify(raw)
  const found = kept.get(key)
  if (found) return found
  try {
    const shown = readStudio(raw)
    const posed =
      typeof raw.pose === "object" && raw.pose !== null && Object.keys(raw.pose).some((key) => key !== "apart")
    const assembled = shown.apart > 0 || posed ? readStudio({ ...raw, pose: { apart: 0 } }) : shown
    const parts = Array.isArray(raw.parts)
      ? (raw.parts as readonly { readonly shape?: { readonly kind?: unknown } }[])
      : []
    const kinds = parts.map((part) => (typeof part.shape?.kind === "string" ? part.shape.kind : ""))
    const read = studioRead(shown, assembled, kinds)
    if (kept.size >= fixedFacts.drawingsKeptPerBlock) kept.delete(kept.keys().next().value!)
    kept.set(key, read)
    return read
  } catch (error) {
    if (error instanceof BlockPropertyError) return undefined
    throw error
  }
}

const whole = (value: number) => String(Math.round(value))

function pictureOf(model: Node): Size | undefined {
  const plot = propOf(model, "plot") as { readonly x?: readonly number[]; readonly y?: readonly number[] } | undefined
  const [x0, x1] = plot?.x ?? [],
    [y0, y1] = plot?.y ?? []
  if (x0 === undefined || x1 === undefined || y0 === undefined || y1 === undefined) return undefined
  return { w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }
}

function smallProblem(doom: Doom, view: StudioView, figure: Node, model: Node, slide: Size, body: number) {
  const block = propOf(figure, "box"),
    picture = pictureOf(model),
    plot = propOf(model, "plot") as { readonly x: readonly number[] } | undefined
  if (!block || !picture || !plot) return []
  const middle = (plot.x[0]! + plot.x[1]!) / 2
  const share = (picture.w * picture.h * view.cover) / (slide.w * slide.h)
  if (share >= room.small) return []
  const grow = Math.sqrt(room.aim / Math.max(share, Number.EPSILON))
  const labels = descendantsOf(doom, figure.id).flatMap((node) => {
    const box = propOf(node, "box")
    return String(propOf(node, "name") ?? "").startsWith("Label: ") && box ? [box] : []
  })
  const sides = new Set(labels.map((box) => (box.x + box.w / 2 < middle ? "left" : "right")))
  const fixes = [
    ...(block.w < body ? [`give the block the body's full width, ${whole(body)}`] : []),
    ...(sides.size > 1 ? ["pin parts on one half of the model so the labels take one side, not two"] : []),
    ...(picture.h < block.h * room.fill
      ? [
          `turn the camera so the model is less wide (it fills ${whole(picture.h)} of the block's ${whole(block.h)} height)`,
        ]
      : []),
  ]
  return [
    {
      code: "figure-small" as const,
      says: `The model draws on ${(share * room.percent).toFixed(1)}% of the slide (a ${whole(picture.w)} by ${whole(picture.h)} picture), too small for the reader to see its parts. Make it about ${grow.toFixed(1)} times larger: ${fixes.length ? fixes.join(", or ") : "give the block more of the slide"}.`,
    },
  ]
}

export function studioProblems(
  doom: Doom,
  figure: Node,
  raw: Readonly<Record<string, unknown>>,
  slide: Size,
  body: number,
): readonly Said[] {
  const read = readOf(raw)
  if (!read) return []
  const model = descendantsOf(doom, figure.id).find((node) => propOf(node, "name") === "Model")
  const picture = model ? pictureOf(model) : undefined
  const pins = picture
    ? read.view.pins.flatMap(({ on, across, behind }): readonly Said[] => {
        if (behind !== undefined)
          return [
            {
              code: "figure-pin-off",
              says: `The dot for ${quote(on)} lands where ${quote(behind)} shows through it, so its leader seems to point at ${quote(behind)}. Give ${quote(on)} a material with transmission 0, or pin ${quote(behind)} instead.`,
            },
          ]
        const size = across * picture.w
        if (size <= 0 || size >= room.dot * 2) return []
        return [
          {
            code: "figure-pin-off",
            says: `${quote(on)} is ${size.toFixed(1)} px across on the slide, under twice the leader's dot, so the dot and its ring hide it. Scale ${quote(on)} by ${String(Math.ceil((room.dot * 2 * room.tenth) / size) / room.tenth)}, or pin a larger part.`,
          },
        ]
      })
    : []
  return [...read.geometry, ...(model ? smallProblem(doom, read.view, figure, model, slide, body) : []), ...pins]
}
