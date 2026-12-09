import { measureWith, type NodeId, propOf, type Resolved, slideLayoutChecked } from "@airdesign/doom"

import type { Laid } from "../families/kit/index.js"
import { lineProblems } from "../line-problems.js"
import { problemRules } from "../problem-rules.js"
import { fixedFacts, spendBuild, stepsLeft } from "../tree/index.js"
import { limitOf } from "./block-room.js"
import { causedByContent, problemWords, px } from "./problem-words.js"

export const fitMeasure = measureWith({})
const estimate = fitMeasure

type Line = { readonly id: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function linesOf(node: Resolved, x: number, y: number, found: Line[]): Line[] {
  for (const kid of node.children) {
    const left = x + kid.box.x
    const top = y + kid.box.y
    for (const line of kid.text?.lines ?? [])
      found.push({ id: kid.id, x: left + line.x, y: top + line.y, w: line.ink, h: line.h })
    linesOf(kid, left, top, found)
  }
  return found
}

export const readable = (drawn: Resolved) => crowding(drawn, fixedFacts.roomLabelGap) === undefined

function crowding(drawn: Resolved, gap: number) {
  const lines = linesOf(drawn, 0, 0, []).toSorted((left, right) => left.x - right.x)
  for (const [at, one] of lines.entries()) {
    const reach = one.x + one.w + gap
    for (let next = at + 1; next < lines.length && lines[next]!.x < reach; next += 1) {
      const two = lines[next]!
      const shared = Math.min(one.y + one.h, two.y + two.h) - Math.max(one.y, two.y)
      if (shared > Math.min(one.h, two.h) * fixedFacts.half && two.id !== one.id) return { one: one.id, two: two.id }
    }
  }
  return undefined
}

export function faultIn(
  { doom: fold, drawn, variables }: Laid,
  slide: NodeId,
  fills: "slide" | undefined,
  checkLines: true | undefined,
  free = Infinity,
  labelGap: true | undefined = undefined,
) {
  const whole = limitOf(fills, variables)
  const limit = free < whole.h ? { h: free, name: "the free area" } : whole
  if (drawn.box.h > limit.h) return `this needs ${px(drawn.box.h)} of height and ${limit.name} holds ${px(limit.h)}`
  const checked = slideLayoutChecked(fold, slide, [drawn], estimate, problemRules, undefined, { limit: stepsLeft() })
  spendBuild(checked.work)
  const problems = checked.problems === "stopped" ? [] : checked.problems
  const tally = { work: 0, limit: stepsLeft() }
  const lines = checkLines === true ? lineProblems(fold, [drawn], undefined, { tally }) : []
  spendBuild(tally.work)
  const first = problems.find(causedByContent) ?? lines[0]
  if (first !== undefined) return problemWords(fold, first)
  const close = labelGap === true ? crowding(drawn, fixedFacts.labelTouch) : undefined
  if (close === undefined) return undefined
  const name = (id: string) => `"${propOf(fold.nodes.get(id as NodeId), "name") ?? "a label"}"`
  return `${name(close.one)} touches ${name(close.two)}`
}
