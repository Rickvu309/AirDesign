import * as doom from "@airdesign/doom"

import { block } from "../catalog/index.js"
import type { Format } from "../variables/index.js"
import { sampleOf } from "./samples.js"

export type Layer = {
  readonly id: string
  readonly name: string
  readonly parent: string | undefined
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly listIndents?: readonly number[]
  readonly fontFamily?: string
  readonly fontSize?: number
  readonly sizes?: readonly number[]
  readonly chars?: string
  readonly lineTops?: readonly number[]
  readonly italicRuns?: readonly string[]
  readonly lines?: number
  readonly ends?: readonly [string, string]
  readonly dash?: string
  readonly stroke?: number
  readonly shape?: string
  readonly filled?: boolean
  readonly path?: string
  readonly hasArrowhead?: boolean
}
export type TextLayer = Layer & {
  readonly fontSize: number
  readonly sizes: readonly number[]
  readonly chars: string
  readonly lineTops: readonly number[]
  readonly lines: number
  readonly right: number
  readonly ink: Layer["box"]
  readonly lineHeight: number
  readonly listEntries: readonly { readonly top: number; readonly indent: number; readonly fontSize: number }[]
}

const estimate = doom.measureWith({})

export const isText = (layer: Layer): layer is TextLayer => layer.fontSize !== undefined

function textGeometry(box: Layer["box"], lines: readonly doom.ResolvedLine[]) {
  const bounds = lines.map(({ x, y, w, h, ink, align }) => {
    const free = Math.max(0, w - ink)
    const shift = align === "center" ? free / 2 : align === "right" ? free : 0
    return { x: x + shift, y, w: align === "justify" ? w : ink, h }
  })
  const left = Math.min(...bounds.map(({ x }) => x))
  const right = Math.max(...bounds.map(({ x, w }) => x + w))
  const top = Math.min(...bounds.map(({ y }) => y))
  const bottom = Math.max(...bounds.map(({ y, h }) => y + h))
  return {
    right: box.x + right,
    ink: { x: box.x + left, y: box.y + top, w: right - left, h: bottom - top },
    lineHeight: lines[0]?.h ?? 0,
    listEntries: lines.flatMap(({ x, y, label, runs }) => {
      const first = runs.find(({ text }) => text.trim() !== "")
      return label === undefined || first === undefined
        ? []
        : [{ top: box.y + y, indent: x - label.x, fontSize: first.size }]
    }),
  }
}

export function layersOf(
  name: string,
  theme: doom.Theme,
  format: Format,
  variant?: string,
  given?: object,
): readonly Layer[] {
  const grown = doom.doomFromTree({
    theme,
    size: format.size,
    slides: [{ children: [block(name, given ?? sampleOf(name, variant), { theme, size: format.size })] }],
  })
  const flat = (nodes: readonly doom.Resolved[], at: { x: number; y: number }, parent?: string): Layer[] =>
    nodes.flatMap((node) => {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)
      const text = doom.propOf(stored, "text")
      const italicRuns = text?.spans.flatMap(({ end, italic }, at, spans) =>
        italic === true ? [text.chars.slice(spans[at - 1]?.end ?? 0, end)] : [],
      )
      const runs = (node.text?.lines ?? []).flatMap(({ runs }) => runs.filter(({ text }) => text.trim() !== ""))
      const [first] = runs
      const words =
        first === undefined || node.text === undefined || node.text === null
          ? {}
          : {
              fontSize: first.size,
              fontFamily: first.font,
              sizes: runs.map(({ size }) => size),
              chars: text?.chars ?? "",
              ...(italicRuns?.length ? { italicRuns } : {}),
              lines: node.text.lines.length,
              ...textGeometry(box, node.text.lines),
              lineTops: node.text.lines.map(({ y }) => y),
              listIndents: node.text.lines.flatMap(({ x, label }) => (label === undefined ? [] : [x - label.x])),
            }
      const stroke = node.stroke === null ? {} : { stroke: node.stroke.weight, dash: node.stroke.dash }
      const storedGeometry = doom.propOf(stored, "geometry")
      const ends: Layer["ends"] =
        storedGeometry?.kind === "line" && "node" in storedGeometry.start && "node" in storedGeometry.end
          ? [storedGeometry.start.node, storedGeometry.end.node]
          : undefined
      const geometry = node.geometry
      const shape = geometry === null ? {} : { shape: geometry.kind === "preset" ? geometry.name : geometry.kind }
      const path = geometry?.kind === "path" ? { path: geometry.d } : {}
      const arrowhead =
        geometry?.kind === "line" ? { hasArrowhead: geometry.arrows.some((arrow) => arrow !== "none") } : {}
      const layer = {
        id: node.id,
        name: doom.propOf(stored, "name") ?? "",
        parent,
        box,
        ...words,
        ...stroke,
        ...(ends === undefined ? {} : { ends }),
        ...shape,
        ...(node.fills.length > 0 ? { filled: true } : {}),
        ...path,
        ...arrowhead,
      }
      return [layer, ...flat(node.children, box, node.id)]
    })
  return flat(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
}
