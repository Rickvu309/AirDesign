import { applyEdit } from "./apply-edit.js"
import { type VariablesOf, reboundAfter, unboundWrites } from "../model/bound.js"
import { changingWrites } from "../model/changing-writes.js"
import { type DeckNameRules, nameFromTitleWrites } from "./deck-name-from-title.js"
import type { Author, Doom, Edit, Write } from "../model/doom.js"
import { freeLineEnds } from "./freed-line-ends.js"
import { type Rev, rev } from "../model/ids.js"
import { detachingWrites } from "../model/linked-block.js"
import type { Measure } from "../layout/measure.js"
import { type Refusal, isRefusal } from "../model/refusal.js"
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
}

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

export function landCompiled(fold: Doom, asked: readonly Write[], by: LandBy): Landing | Refusal {
  const edit = (writes: readonly Write[]): Edit => ({
    once: by.once,
    author: by.author,
    writes,
    ...(by.readBase === undefined ? {} : { readBase: by.readBase }),
    ...(by.phase === undefined ? {} : { phase: by.phase }),
  })
  const settled = (writes: readonly Write[]) => {
    const freed = freeLineEnds(fold, writes, by.measure, by.seen)
    return [...freed, ...detachingWrites(fold, freed), ...unboundWrites(fold, freed)]
  }
  const given = changingWrites(fold, asked)
  const own = given.length === 0 ? given : settled(given)
  const first = own.length === 0 && by.phase === undefined ? fold : landOn(fold, edit(own))
  if (isRefusal(first)) return first
  const named = nameFromTitleWrites(fold, asked, by.starts, first)
  const rebound = by.variables === undefined ? [] : reboundAfter(fold, own, first, by.variables)
  if (named.length === 0 && rebound.length === 0) return { after: first, edit: edit(own), named }
  const writes = [...(named.length === 0 ? own : settled([...given, ...named])), ...rebound]
  const after = landOn(fold, edit(writes))
  return isRefusal(after) ? after : { after, edit: edit(writes), named }
}
