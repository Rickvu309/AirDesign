import * as doom from "@airdesign/doom"

import { turns } from "./hand-back.js"

const linesPerTurn = 2_000
const arranging = new Set(["move", "group", "ungroup"])

function measuredOnce(measure: doom.Measure): doom.Measure {
  const held = new WeakMap<
    doom.Text,
    Map<string, { readonly theme: doom.Theme; readonly measured: ReturnType<doom.Measure> }>
  >()
  return (text, theme, width, fit) => {
    const key = `${String(width)}|${String(fit)}`
    const kept = held.get(text) ?? new Map()
    held.set(text, kept)
    const found = kept.get(key)
    if (found?.theme === theme) return found.measured
    const measured = measure(text, theme, width, fit)
    kept.set(key, { theme, measured })
    return measured
  }
}

const idsOf = (intent: doom.Intent): readonly doom.NodeId[] => {
  const asked = intent as {
    readonly targets?: readonly doom.NodeId[]
    readonly target?: doom.NodeId
    readonly parent?: doom.NodeId
  }
  return [
    ...(asked.targets ?? []),
    ...(asked.target === undefined ? [] : [asked.target]),
    ...(asked.parent === undefined ? [] : [asked.parent]),
  ]
}

function linesIn(view: doom.Doom, top: doom.NodeId): number {
  let lines = 1
  for (const node of [view.nodes.get(top), ...doom.descendantsOf(view, top)])
    lines += node === undefined ? 0 : (doom.propOf(node, "text")?.paras.length ?? 0)
  return lines
}

export async function laidAhead(
  view: doom.Doom,
  intent: doom.Intent,
  measure: doom.Measure | undefined,
): Promise<doom.Measure | undefined> {
  if (!arranging.has(intent.op)) return measure
  const once = measuredOnce(measure ?? doom.measureWith({}))
  const ids = idsOf(intent)
  const turn = turns(linesPerTurn)
  for (const slide of new Set(ids.flatMap((id) => doom.slideOf(view, id) ?? [])))
    for (const top of doom.joinedTops(view, slide, ids)) {
      await turn.give()
      doom.solveLayout(view, slide, once, undefined, new Set([top]))
      turn.spend(linesIn(view, top))
    }
  return once
}
