import { type ProblemRules, type LayoutProblem, layoutProblems } from "../findings/index.js"
import { type Measure, solveLayout } from "../layout/index.js"
import { deckOf as deckLook, descendantsOf, propOf } from "../model/index.js"
import type { Doom, NodeId, Text } from "../model/index.js"

const slack = 0.5

type Look = { readonly measure: Measure; readonly rules: ProblemRules }

export type Laid = {
  readonly boxes: ReadonlyMap<NodeId, { readonly w: number; readonly h: number }>
  readonly needs: ReadonlyMap<NodeId, number>
}

const overflowNeeds = (problems: readonly LayoutProblem[]): ReadonlyMap<NodeId, number> =>
  new Map(problems.flatMap((problem) => (problem.code === "overflow" ? [[problem.node, problem.need] as const] : [])))

export function laidOut(doom: Doom, slide: NodeId, options: Look): Laid {
  return {
    boxes: new Map(solveLayout(doom, slide, options.measure)),
    needs: overflowNeeds(layoutProblems(doom, [slide], options.measure, options.rules)),
  }
}

function measuredGrowth(source: Text, redacted: Text, width: number, doom: Doom, measure: Measure): boolean {
  const { theme } = deckLook(doom)
  const pad = (source.padding?.l ?? 0) + (source.padding?.r ?? 0)
  const room = source.resize === "widthAndHeight" || source.wrap === "none" ? null : Math.max(1, width - pad)
  const was = measure(source, theme, room)
  const now = measure(redacted, theme, room)
  return now.w > was.w + slack || now.h > was.h + slack
}

export function* grownTexts(
  source: Doom,
  before: ReadonlyMap<NodeId, Laid>,
  redacted: Doom,
  slides: readonly NodeId[],
  options: Look,
): Generator<void, ReadonlySet<NodeId>> {
  const grown = new Set<NodeId>()
  for (const slide of slides) {
    const was = before.get(slide)!
    const now = laidOut(redacted, slide, options)
    for (const node of descendantsOf(redacted, slide)) {
      const text = propOf(node, "text")
      const sourceText = propOf(source.nodes.get(node.id), "text")
      if (text === undefined || sourceText === undefined) continue
      const box = was.boxes.get(node.id) ?? propOf(node, "box") ?? { w: 0, h: 0 }
      const after = now.boxes.get(node.id) ?? box
      const need = now.needs.get(node.id)
      if (
        after.w > box.w + slack ||
        after.h > box.h + slack ||
        (need !== undefined && need > (was.needs.get(node.id) ?? 0) + slack) ||
        measuredGrowth(sourceText, text, box.w, source, options.measure)
      )
        grown.add(node.id)
    }
    yield
  }
  return grown
}
