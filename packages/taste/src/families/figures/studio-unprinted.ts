import { type TemplateNode, drawBlock } from "../../tree/index.js"
import type { Flat } from "./camera.js"
import { isRecord } from "./scene-read.js"
import type { Marked, Stroke } from "./studio-dimensions.js"
import { readDimensions } from "./studio-measure.js"
import type { Room } from "./studio.js"

type Pin = { readonly on: string; readonly label: string }
export type Unprinted = ReturnType<typeof unprintedStudio>

const records = (raw: unknown) => (Array.isArray(raw) ? raw.filter(isRecord) : [])

export function unprintedStudio(raw: Readonly<Record<string, unknown>>) {
  const parts = records(raw.parts)
  const grouped = new Map(parts.map(({ name, group }) => [String(name), group]))
  const { dimensions } = isRecord(raw.studio) ? raw.studio : {}
  const lit = typeof raw.highlight === "string" && raw.highlight !== "" ? raw.highlight : undefined
  const measures = readDimensions(dimensions, [...grouped.keys()])
  return {
    dimensions: measures,
    measures: measures.map((each) => ({ ...each, points: [] })),
    pins: records(raw.pins).map(({ on, label }): Pin => ({ on: String(on), label: String(label) })),
    lit: (on: string) => lit !== undefined && (on === lit || grouped.get(on) === lit),
  }
}

const spot: Flat = [0, 0]
const strokes: readonly Stroke[] = [false, true].map((ends) => ({ from: spot, to: spot, start: ends, end: ends }))

export function unprinted({ pins, measures }: Unprinted, { w, h, pad, labels, dimensions }: Room) {
  const sized = (width: number, height: number) => ({ x: 0, y: 0, w: width, h: height })
  const layer: TemplateNode = drawBlock({
    type: "shape",
    name: JSON.stringify({ w, h, pad, labels, dimensions }),
    props: { geometry: { kind: "rect" } },
  })
  return {
    w,
    h,
    callouts: pins.map(({ on }, at) => ({
      on,
      side: "left" as const,
      point: spot,
      end: spot,
      label: sized(labels.w, labels.heights[at]!),
    })),
    marks: measures.map(({ text }, at): Marked => ({
      text,
      label: sized(...dimensions!.sizes[at]!),
      away: spot,
      strokes,
      arc: [spot],
      arcBox: sized(1, 1),
    })),
    layers: [layer],
    count: 1,
    fits: true,
  }
}
