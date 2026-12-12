import * as doom from "@airdesign/doom"

import { turns } from "./hand-back.js"

const workPerTurn = 2_000
const charsPerLine = 16
const arranging = new Set(["move", "group", "ungroup"])
const freeing = new Set(["remove", "replace"])

const topsOf = (view: doom.Doom, slide: doom.NodeId, intent: doom.Intent, ids: readonly doom.NodeId[]) =>
  freeing.has(intent.op) ? doom.freedTops(view, slide, ids) : doom.joinedTops(view, slide, ids)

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

function workIn(view: doom.Doom, top: doom.NodeId): number {
  let work = 1
  for (const node of [view.nodes.get(top), ...doom.descendantsOf(view, top)]) {
    const text = node === undefined ? undefined : doom.propOf(node, "text")
    if (text !== undefined) work += text.paras.length + text.spans.length + Math.ceil(text.chars.length / charsPerLine)
  }
  return work
}

export function charsAhead(view: doom.Doom, intent: doom.Intent): number {
  if (!arranging.has(intent.op) && !freeing.has(intent.op)) return 0
  const ids = idsOf(intent)
  let chars = 0
  for (const slide of new Set(ids.flatMap((id) => doom.slideOf(view, id) ?? [])))
    for (const top of topsOf(view, slide, intent, ids))
      for (const node of [view.nodes.get(top), ...doom.descendantsOf(view, top)]) {
        const text = node === undefined ? undefined : doom.propOf(node, "text")
        if (text !== undefined) chars += text.chars.length
      }
  return chars
}

const storedAtLeast = (node: doom.Node | undefined): number => {
  const text = node === undefined ? undefined : doom.propOf(node, "text")
  return text === undefined ? 0 : text.chars.length + 9 * text.spans.length + 2 * text.paras.length
}

export function copiesPastRoom(view: doom.Doom, intent: doom.Intent): boolean {
  if (intent.op !== "copy") return false
  let held = 0
  for (const top of intent.targets)
    for (const node of [view.nodes.get(top), ...doom.descendantsOf(view, top)]) held += storedAtLeast(node)
  if (held === 0) return false
  for (const node of view.nodes.values()) held += storedAtLeast(node)
  return held > doom.limits.deckBytes
}

export async function laidAhead(
  view: doom.Doom,
  intent: doom.Intent,
  measure: doom.Measure | undefined,
): Promise<doom.Measure | undefined> {
  if (!arranging.has(intent.op) && !freeing.has(intent.op)) return measure
  const once = measuredOnce(measure ?? doom.measureWith({}))
  const ids = idsOf(intent)
  const turn = turns(workPerTurn)
  for (const slide of new Set(ids.flatMap((id) => doom.slideOf(view, id) ?? []))) {
    let chunk = new Set<doom.NodeId>()
    let work = 0
    const lay = async () => {
      if (chunk.size === 0) return
      await turn.give()
      doom.solveLayout(view, slide, once, undefined, chunk)
      turn.spend(work)
      chunk = new Set()
      work = 0
    }
    for (const top of topsOf(view, slide, intent, ids)) {
      const more = workIn(view, top)
      if (more > workPerTurn) {
        await lay()
        for (const held of doom.descendantsOf(view, top)) {
          if (doom.propOf(held, "text") === undefined) continue
          await turn.give()
          doom.solveLayout(view, held.id, once)
          turn.spend(workIn(view, held.id))
        }
      }
      if (work + more > workPerTurn) await lay()
      chunk.add(top)
      work += more
    }
    await lay()
  }
  return once
}
