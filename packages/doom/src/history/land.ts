import { applyEdit } from "./apply-edit.js"
import { type VariablesOf, reboundAfter, unboundWrites } from "../model/index.js"
import { changingWrites } from "../model/index.js"
import { type DeckNameRules, nameFromTitleWrites } from "./deck-name-from-title.js"
import type { Author, Doom, Edit, Write } from "../model/index.js"
import { freeLineEnds } from "./freed-line-ends.js"
import { type Rev, rev } from "../model/index.js"
import { detachingWrites, freedSizing, handWrites } from "../model/index.js"
import type { Measure } from "../layout/index.js"
import { type Refusal, isRefusal } from "../model/index.js"
import { onTop } from "./view-of.js"

export type LandBy = {
  readonly author: Author
  readonly once: string
  readonly measure: Measure
  readonly starts: DeckNameRules
  readonly readBase?: Rev
  readonly phase?: "start" | "stop"
  readonly seen?: Doom
  readonly variables?: VariablesOf
  readonly refit?: Refit
}

export type Refit = (before: Doom, writes: readonly Write[], after: Doom) => readonly Write[] | Refusal

function readAt(read: Doom, write: Write): Write {
  if (write.base === undefined || write.base <= read.rev) return write
  const { base: _base, ...rest } = write
  const was = read.revs.get(write.node)?.get(write.prop)
  return was === undefined ? rest : { ...rest, base: was }
}

export const refitOver = (read: Doom, own: readonly Write[], refitted: readonly Write[]): readonly Write[] => [
  ...own.filter((write) => !refitted.some(({ node, prop }) => node === write.node && prop === write.prop)),
  ...refitted.map((write) => readAt(read, write)),
]

export type Landing = { readonly after: Doom; readonly edit: Edit; readonly named: readonly Write[] }

export function landOn(fold: Doom, edit: Edit): Doom | Refusal {
  const made = onTop(fold, edit).writes
  const writes = edit.writes.map((write, at) => (write.base === undefined ? made[at]! : write))
  return applyEdit(fold, { ...edit, writes, rev: rev(fold.rev + 1) })
}

export function land(fold: Doom, asked: readonly Write[], by: LandBy): Landing | Refusal {
  const size = asked.find(({ node, prop }) => prop === "size" && fold.nodes.get(node)?.type === "deck")
  if (size !== undefined)
    return { refused: "shape", node: size.node, prop: "size", field: "size", expect: { code: "variables-intent" } }
  return landCompiled(fold, asked, by)
}

export function settledStep(fold: Doom, writes: readonly Write[]): readonly Write[] {
  const settled = [
    ...writes,
    ...handWrites(fold, writes),
    ...detachingWrites(fold, writes),
    ...unboundWrites(fold, writes),
  ]
  return freedSizing(fold, settled)
}

export function landCompiled(fold: Doom, asked: readonly Write[], by: LandBy): Landing | Refusal {
  const edit = (writes: readonly Write[]): Edit => ({
    once: by.once,
    author: by.author,
    writes,
    ...(by.readBase === undefined ? {} : { readBase: by.readBase }),
    ...(by.phase === undefined ? {} : { phase: by.phase }),
  })
  const settled = (writes: readonly Write[]) => {
    return settledStep(fold, freeLineEnds(fold, writes, by.measure, by.seen))
  }
  const given = changingWrites(fold, asked)
  const own = given.length === 0 ? given : settled(given)
  const first = own.length === 0 && by.phase === undefined ? fold : landOn(fold, edit(own))
  if (isRefusal(first)) return first
  const named = nameFromTitleWrites(fold, asked, by.starts, first)
  const rebound = by.variables === undefined ? [] : reboundAfter(fold, own, first, by.variables)
  const refitted = by.refit === undefined || own.length === 0 ? [] : by.refit(fold, own, first)
  if (isRefusal(refitted)) return refitted
  if (named.length === 0 && rebound.length === 0 && refitted.length === 0)
    return { after: first, edit: edit(own), named }
  const writes = refitOver(fold, [...(named.length === 0 ? own : settled([...given, ...named])), ...rebound], refitted)
  const after = landOn(fold, edit(writes))
  return isRefusal(after) ? after : { after, edit: edit(writes), named }
}
