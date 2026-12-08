import * as doom from "@airdesign/doom"

import { resolvedTree } from "../catalog/index.js"
import { zoneLayout } from "../families/zones/index.js"
import { lineProblems } from "../line-problems.js"
import { kitFor } from "../parts/index.js"
import { problemRules } from "../problem-rules.js"
import { formats, variablesOf } from "../variables/index.js"

const measure = doom.measureWith({})
const size = formats[0]!.size

export type PosterInput = Pick<Parameters<typeof zoneLayout>[0], "parts" | "zones" | "links" | "spread" | "cards">

export function posterDrawing(theme: doom.Theme, input: PosterInput) {
  const kit = kitFor({ name: "zone-fixture" }, { theme, variables: variablesOf(theme, size) })
  const { child } = zoneLayout(
    {
      limits: { most: 4, across: 6 },
      growth: 1,
      form: "poster",
      ...input,
      refuse: (field, note) => {
        throw new Error(`${field}: ${note}`)
      },
    },
    kit,
  )
  const tree = resolvedTree("zone-fixture", child, { theme, size })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const slide = grown.slides[0]!
  const resolved = doom.resolveSlide(grown.doom, slide, measure)
  const named = (nodes: readonly doom.Resolved[], x: number, y: number): readonly [string, doom.Box][] =>
    nodes.flatMap((node) => {
      const id = doom.readNodeId(node.id)
      const name = doom.propOf(id === undefined ? undefined : grown.doom.nodes.get(id), "name") ?? ""
      const box = { ...node.box, x: x + node.box.x, y: y + node.box.y }
      return [[name, box] as const, ...named(node.children, box.x, box.y)]
    })
  const sizesOf = (layer: doom.Resolved): readonly number[] => [
    ...(layer.text?.lines.flatMap((line) => line.runs.map((run) => run.size)) ?? []),
    ...layer.children.flatMap(sizesOf),
  ]
  const linesOf = (layer: doom.Resolved): readonly string[] => [
    ...(layer.text?.lines.map((line) => line.runs.map((run) => run.text).join("")) ?? []),
    ...layer.children.flatMap(linesOf),
  ]
  const inked = (nodes: readonly doom.Resolved[]): readonly (readonly [string, number])[] =>
    nodes.flatMap((node): readonly (readonly [string, number])[] => {
      const id = doom.readNodeId(node.id)
      const name = doom.propOf(id === undefined ? undefined : grown.doom.nodes.get(id), "name") ?? ""
      const lines = node.text?.lines ?? []
      return [
        ...(lines.length === 0 ? [] : [[name, Math.max(...lines.map(({ ink }) => ink))] as const]),
        ...inked(node.children),
      ]
    })
  return {
    boxes: new Map(named(resolved, 0, 0)),
    textWidths: new Map(inked(resolved)),
    problems: [
      ...lineProblems(grown.doom, resolved),
      ...doom.slideLayoutProblems(grown.doom, slide, resolved, measure, problemRules),
    ],
    crossings: lineProblems(grown.doom, resolved, "slide").reduce(
      (count, problem) => count + (problem.code === "line-crossing" ? problem.count : 0),
      0,
    ),
    sizes: resolved.flatMap(sizesOf),
    lines: resolved.flatMap(linesOf),
    cardWidth: kit.number("{sizing.zonePoster.card.w}"),
    room: kit.number("{sizing.zonePoster.w}"),
  }
}
