import { type VariablesOf, reboundAfter } from "../model/index.js"
import type { Author, Doom, Edit, Landed, RunUndo, Write } from "../model/index.js"
import { type Bound, descendantsOf, propOf, sameValue } from "../model/index.js"
import { blockMark, handFieldOf, isHandWriteKey } from "../model/index.js"
import { freeLineEnds } from "./freed-line-ends.js"
import type { NodeId, Rev, WriteKey } from "../model/index.js"
import { invert } from "./invert.js"
import { boundBack } from "./bound-in-fold.js"
import { type RunEdit, type Undone, invertRun, valueIn } from "./invert-run.js"
import { type LinkedBefore, keepsLink } from "./undo-keeps-link.js"
import { landOn } from "./land.js"
import { lineEndsBack } from "./line-ends-back.js"
import { blockRead, linkKeptOff } from "./link-back.js"
import type { Measure } from "../layout/index.js"
import { type Refusal, isRefusal } from "../model/index.js"
import { type LayerPositions, onStandingLayers } from "./standing-layers.js"

export type Pressed = {
  readonly writes: readonly Write[]
  readonly since: Rev
  readonly measuredIn: ReadonlyMap<NodeId, NodeId | null>
  readonly lines: ReadonlyMap<NodeId, unknown>
}

export type Undoable =
  | { readonly step: Landed; readonly before: Doom }
  | { readonly run: readonly RunEdit[]; readonly started?: LayerPositions | Doom | undefined }
  | { readonly pressed: Pressed }

export type UndoBy = {
  readonly author: Author
  readonly once: string
  readonly measure: Measure
  readonly owned: ReadonlySet<Rev>
  readonly readBase?: Rev
  readonly runUndo?: RunUndo
  readonly variables?: VariablesOf
}

export type Undoing = { readonly after: Doom; readonly edit: Edit } & Omit<Undone, "writes">

const nothingStays = { kept: [], left: [], waiting: [] } as const

function endsOnly(fold: Doom, write: Write, pressed: Pressed, at: Rev): Write | undefined {
  if (write.prop !== "geometry") return undefined
  const ends = lineEndsBack(write.value, propOf(fold.nodes.get(write.node), "geometry"), pressed.lines.get(write.node))
  return ends === undefined ? undefined : { ...write, value: ends, base: at }
}

function onStandingOnly(fold: Doom, pressed: Pressed, owned: ReadonlySet<Rev>): readonly Write[] {
  const theirs = (write: Pick<Write, "node" | "prop" | "base">) => {
    const at = fold.revs.get(write.node)?.get(write.prop)
    return at !== undefined && at > pressed.since && !owned.has(at) && (write.base ?? 0) < at
  }
  const kept = pressed.writes.flatMap((write) => {
    if (write.prop === "bound") return boundOnStanding(fold, pressed, owned, write, theirs)
    if (!theirs(write)) return [write]
    const ends = endsOnly(fold, write, pressed, fold.revs.get(write.node)!.get(write.prop)!)
    return ends === undefined ? [] : [ends]
  })
  const linked = linkKeptOff(fold, kept, pressed.since, (at) => owned.has(at))
  return onStandingLayers(fold, linked, pressed.since, pressed.since, pressed.measuredIn)
}

function boundOnStanding(
  fold: Doom,
  pressed: Pressed,
  owned: ReadonlySet<Rev>,
  write: Write,
  theirs: (write: Pick<Write, "node" | "prop" | "base">) => boolean,
): readonly Write[] {
  const taken = theirs(write)
  const values = pressed.writes.filter((each) => each.node === write.node && each.prop !== "bound")
  const restores = (prop: string) => {
    const at = fold.revs.get(write.node)?.get(prop as WriteKey)
    if (at !== undefined && at > pressed.since && !owned.has(at)) return false
    return !taken || values.some((each) => each.prop === prop)
  }
  const now = propOf(fold.nodes.get(write.node), "bound")
  const value = boundBack(now, write.value as Bound | null, restores)
  if (sameValue(value ?? {}, now ?? {})) return []
  return [{ ...write, value, ...(taken ? { base: fold.revs.get(write.node)!.get("bound")! } : {}) }]
}

function linkedBefore(fold: Doom, undoable: Undoable, owned: ReadonlySet<Rev>): LinkedBefore | undefined {
  if ("run" in undoable) return undefined
  if ("step" in undoable) {
    const { before, step } = undoable
    return {
      origin: (root) => propOf(before.nodes.get(root), "origin"),
      inside: (root) => descendantsOf(before, root).map((node) => node.id),
      wrote: new Map(step.writes.flatMap((write) => (write.prop === "origin" ? [[write.node, write.value]] : []))),
      changed: (node, key) => {
        const was = before.nodes.get(node)
        return was === undefined || !sameValue(valueIn(was, key), valueIn(fold.nodes.get(node)!, key))
      },
      since: step.rev,
      mine: (at) => at === step.rev || owned.has(at),
    }
  }
  const { pressed } = undoable
  return {
    origin: (root) => pressed.writes.find((write) => write.node === root && write.prop === "origin")?.value,
    inside: () => [],
    wrote: new Map(),
    changed: () => true,
    since: pressed.since,
    mine: (at) => owned.has(at),
  }
}

function inverse(fold: Doom, undoable: Undoable, owned: ReadonlySet<Rev>): Undone & { readonly last: Doom } {
  if ("step" in undoable)
    return { writes: invert(undoable.before, fold, undoable.step, owned), ...nothingStays, last: undoable.before }
  if ("run" in undoable) return { ...invertRun(fold, undoable.run, owned, undoable.started), last: fold }
  return { writes: onStandingOnly(fold, undoable.pressed, owned), ...nothingStays, last: fold }
}

function marksWithFields(fold: Doom, writes: readonly Write[]): readonly Write[] {
  const fields = new Set(writes.map(({ node, prop }) => `${node}/${prop}`))
  return writes.filter(({ node, prop }) => {
    if (!isHandWriteKey(prop)) return true
    const field = handFieldOf(prop)
    if (field === blockMark) return true
    const held = field.split(".")[0] as WriteKey
    const revs = fold.revs.get(node)
    return fields.has(`${node}/${held}`) || (revs?.get(held) ?? 0) <= (revs?.get(prop) ?? 0)
  })
}

export function undo(fold: Doom, undoable: Undoable, by: UndoBy): Undoing | Refusal {
  const { writes: restored, last, ...stays } = inverse(fold, undoable, by.owned)
  const was = linkedBefore(fold, undoable, by.owned)
  const inverted = was === undefined ? restored : [...restored, ...keepsLink(fold, restored, was)]
  const edit: Edit = {
    once: by.once,
    author: by.author,
    writes: freeLineEnds(fold, marksWithFields(fold, inverted), by.measure, fold, last).map((write) =>
      blockRead(fold, write),
    ),
    ...(by.readBase === undefined ? {} : { readBase: by.readBase }),
    ...(by.runUndo === undefined ? {} : { runUndo: by.runUndo }),
  }
  if (edit.writes.length === 0) return { after: fold, edit, ...stays }
  const after = landOn(fold, edit)
  if (isRefusal(after)) return after
  const rebound = by.variables === undefined ? [] : reboundAfter(fold, edit.writes, after, by.variables)
  if (rebound.length === 0) return { after, edit, ...stays }
  const restyled = { ...edit, writes: [...edit.writes, ...rebound] }
  const again = landOn(fold, restyled)
  return isRefusal(again) ? again : { after: again, edit: restyled, ...stays }
}
