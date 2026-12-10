import { type ProblemRules, type LayoutProblem, slideLayoutChecked } from "../findings/index.js"
import { type Measure, resolveSlideChecked, solveLayout } from "../layout/index.js"
import type { LayoutBox } from "../model/index.js"
import { deckOf as deckLook, descendantsOf, propOf } from "../model/index.js"
import type { Doom, NodeId, Text } from "../model/index.js"

const slack = 0.5
const textsPerStep = 500
const laidChars = 200_000

type Look = { readonly measure: Measure; readonly rules: ProblemRules }

export type Laid = {
  readonly boxes: ReadonlyMap<NodeId, { readonly w: number; readonly h: number }>
  readonly needs: ReadonlyMap<NodeId, number>
}

const overflowNeeds = (problems: readonly LayoutProblem[]): ReadonlyMap<NodeId, number> =>
  new Map(problems.flatMap((problem) => (problem.code === "overflow" ? [[problem.node, problem.need] as const] : [])))

export function* overflowsSteps(
  doom: Doom,
  slide: NodeId,
  measure: Measure,
  rules: ProblemRules,
  boxes: ReadonlyMap<NodeId, LayoutBox>,
): Generator<void, readonly LayoutProblem[]> {
  if (doom.nodes.get(slide)?.type !== "slide") return []
  const { layers } = resolveSlideChecked(doom, slide, measure, boxes, { placeLabels: false })
  if (layers === "stopped") return []
  yield
  const { problems } = slideLayoutChecked(doom, slide, layers, measure, rules, new Map(), { fits: true })
  return problems === "stopped" ? [] : problems.filter(({ code }) => code === "overflow")
}

export function overflowsOf(doom: Doom, slide: NodeId, measure: Measure, rules: ProblemRules) {
  const steps = overflowsSteps(doom, slide, measure, rules, solveLayout(doom, slide, measure))
  for (;;) {
    const step = steps.next()
    if (step.done === true) return step.value
  }
}

const heavy = (doom: Doom, slide: NodeId): boolean =>
  descendantsOf(doom, slide).reduce((sum, node) => sum + (propOf(node, "text")?.chars.length ?? 0), 0) > laidChars

export function* laidOut(doom: Doom, slide: NodeId, options: Look): Generator<void, Laid> {
  if (heavy(doom, slide)) return { boxes: new Map(), needs: new Map() }
  const boxes = solveLayout(doom, slide, options.measure)
  yield
  const overflows = yield* overflowsSteps(doom, slide, options.measure, options.rules, boxes)
  return { boxes: new Map(boxes), needs: overflowNeeds(overflows) }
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
    if (heavy(source, slide) || heavy(redacted, slide)) {
      yield
      continue
    }
    const was = before.get(slide)!
    const now = yield* laidOut(redacted, slide, options)
    for (const [at, node] of descendantsOf(redacted, slide).entries()) {
      if (at > 0 && at % textsPerStep === 0) yield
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
