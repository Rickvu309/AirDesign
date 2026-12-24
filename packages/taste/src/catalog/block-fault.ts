import {
  deckOf,
  type NodeId,
  type ProblemRules,
  propOf,
  type Resolved,
  slideLayoutChecked,
  type Theme,
} from "@airdesign/doom"

import type { Laid } from "../families/kit/index.js"
import { lineProblems } from "../line-problems.js"
import { blockRulesOf } from "../problem-rules.js"
import { fixedFacts, quote, spendBuild, stepsLeft } from "../tree/index.js"
import { limitOf } from "./block-room.js"
import { fitMeasure, fitServes } from "../variables/index.js"
import { causedByContent, problemWords, px } from "./problem-words.js"

const fit = fitMeasure

type Line = { readonly id: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function linesOf(node: Resolved, x: number, y: number, found: Line[]): Line[] {
  for (const kid of node.children) {
    const left = x + kid.box.x
    const top = y + kid.box.y
    for (const line of kid.text?.lines ?? []) {
      const free = Math.max(0, line.w - line.ink)
      const shift = line.align === "center" ? free / 2 : line.align === "right" ? free : 0
      found.push({ id: kid.id, x: left + line.x + shift, y: top + line.y, w: line.ink, h: line.h })
    }
    linesOf(kid, left, top, found)
  }
  return found
}

export const labelGapOf = (labelsApart: true | undefined, theme: Theme) =>
  labelsApart === true ? fixedFacts[fitServes(theme) ? "labelTouch" : "labelTouchEstimated"] : undefined

function touching(drawn: Resolved, apart: number) {
  const lines = linesOf(drawn, 0, 0, []).toSorted((left, right) => left.x - right.x)
  for (const [at, one] of lines.entries()) {
    const reach = one.x + one.w + apart
    for (let next = at + 1; next < lines.length && lines[next]!.x < reach; next += 1) {
      const two = lines[next]!
      const shared = Math.min(one.y + one.h, two.y + two.h) - Math.max(one.y, two.y)
      if (shared > Math.min(one.h, two.h) * fixedFacts.half && two.id !== one.id) return [one.id, two.id] as const
    }
  }
  return undefined
}

export function faultIn(
  { doom: fold, drawn, variables, rules: given }: Laid & { readonly rules?: ProblemRules | undefined },
  slide: NodeId,
  fills: "slide" | "margins" | undefined,
  checkLines: true | undefined,
  free = Infinity,
  labelsApart: number | undefined = undefined,
  asked?: number,
) {
  const whole = limitOf(fills, variables)
  const limit =
    asked !== undefined ? { h: asked, name: "its box" } : free < whole.h ? { h: free, name: "the free area" } : whole
  if (drawn.box.h > limit.h) return `this needs ${px(drawn.box.h)} of height and ${limit.name} holds ${px(limit.h)}`
  const rules = given ?? blockRulesOf(deckOf(fold).size)
  const checked = slideLayoutChecked(fold, slide, [drawn], fit, rules, undefined, { limit: stepsLeft() })
  spendBuild(checked.work)
  const problems = checked.problems === "stopped" ? [] : checked.problems
  const tally = { work: 0, limit: stepsLeft() }
  const lines = checkLines === true ? lineProblems(fold, [drawn], undefined, { tally }) : []
  spendBuild(tally.work)
  const first = problems.find(causedByContent) ?? lines[0]
  if (first !== undefined) return problemWords(fold, first)
  const touched = labelsApart === undefined ? undefined : touching(drawn, labelsApart)
  if (touched === undefined) return undefined
  const name = (id: string) => quote(propOf(fold.nodes.get(id as NodeId), "name") ?? "a label")
  return `${name(touched[0])} touches ${name(touched[1])}`
}
