import { measureWith, type NodeId, slideLayoutChecked } from "@airdesign/doom"

import type { Laid } from "../families/kit/index.js"
import { lineProblems } from "../line-problems.js"
import { problemRules } from "../problem-rules.js"
import { spendBuild, stepsLeft } from "../tree/index.js"
import { limitOf } from "./block-room.js"
import { causedByContent, problemWords, px } from "./problem-words.js"

const estimate = measureWith({})

export function faultIn(
  { doom: fold, drawn, variables }: Laid,
  slide: NodeId,
  fills: "slide" | undefined,
  checkLines: true | undefined,
  free = Infinity,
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
  return first === undefined ? undefined : problemWords(fold, first)
}
