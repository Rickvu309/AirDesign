import { type VariablesOf, reboundAfter } from "../model/index.js"
import type { Author, Doom, Edit, Landed, RunUndo, Write } from "../model/index.js"
import {
  type Bound,
  changingWrites,
  descendantsOf,
  detachingWrites,
  parentOf,
  propOf,
  sameValue,
} from "../model/index.js"
import { blockMark, cellOf } from "../model/index.js"
import { freeLineEnds } from "./freed-line-ends.js"
import type { NodeId, Rev, WriteKey } from "../model/index.js"
import { invert } from "./invert.js"
import { boundBack } from "./bound-in-fold.js"
import { type RunEdit, type Undone, invertRun, valueIn } from "./invert-run.js"
import { type LinkedBefore, dataSince, keepsLink } from "./undo-keeps-link.js"
import { landOn, refitOver } from "./land.js"
import { lineEndsBack } from "./line-ends-back.js"
import { blockRead, linkKeptOff } from "./link-back.js"
import type { Measure } from "../layout/index.js"
import { type Refusal, isRefusal } from "../model/index.js"
import { type LayerPositions, onStandingLayers } from "./standing-layers.js"

type Redraw = (fold: Doom, roots: readonly NodeId[]) => readonly Write[] | Refusal

function linkedRoot(fold: Doom, node: NodeId): NodeId | undefined {
  for (let at: NodeId | undefined = node, hops = 0; at !== undefined && hops <= fold.nodes.size; hops += 1) {
    const each = fold.nodes.get(at)
    if (propOf(each, "origin") !== undefined) return at
    at = parentOf(each)?.id
  }
  return undefined
}

const linked = (fold: Doom, node: NodeId) => propOf(fold.nodes.get(node), "origin") !== undefined

const resized = (fold: Doom, { node, prop, value }: Write) => {
  const now = propOf(fold.nodes.get(node), "box")
  const box = value as { readonly w?: unknown; readonly h?: unknown } | null
  return prop === "box" && now !== undefined && (box?.w !== now.w || box?.h !== now.h)
}

type DataSince = (root: NodeId) => boolean

function redrawnRoots(fold: Doom, writes: readonly Write[], before: Doom, dataSince: DataSince, theirs: DataSince) {
  const held = (node: NodeId) => linked(fold, node) && linked(before, node)
  const inside = new Set(writes.flatMap((write) => (linked(fold, write.node) ? [] : [linkedRoot(fold, write.node)])))
  const fromInside = new Set(
    detachingWrites(
      fold,
      writes.filter((write) => !linked(fold, write.node) && write.prop !== "bound"),
    ).map(({ node }) => node),
  )
  const unlinked = new Set([
    ...detachingWrites(fold, writes).flatMap(({ node }) => (held(node) && fromInside.has(node) ? [node] : [])),
    ...writes.flatMap((write) =>
      resized(fold, write) && held(write.node) && !inside.has(write.node) && theirs(write.node) ? [write.node] : [],
    ),
  ])
  const released = new Set(
    writes.flatMap((write) => {
      if (cellOf(write.prop).kind !== "mark" || write.value === true) return []
      const root = linkedRoot(fold, write.node)
      return root === undefined || root === write.node || unlinked.has(root) || !held(root) || !dataSince(root)
        ? []
        : [write.node]
    }),
  )
  return { unlinked, released }
}

function redrawnOver(
  fold: Doom,
  writes: readonly Write[],
  redraw: Redraw,
  land: (writes: readonly Write[]) => Doom | Refusal,
  before: Doom,
  dataSince: DataSince,
  theirs: DataSince,
): { readonly kept: readonly Write[]; readonly drawn: readonly Write[] } | Refusal | undefined {
  const { unlinked, released } = redrawnRoots(fold, writes, before, dataSince, theirs)
  if (unlinked.size === 0 && released.size === 0) return undefined
  const kept = writes.filter((write) => {
    const root = linkedRoot(fold, write.node)
    return (
      root === undefined ||
      root === write.node ||
      !unlinked.has(root) ||
      !detachingWrites(fold, [write]).some(({ node }) => node === root)
    )
  })
  const after = land(kept)
  if (isRefusal(after)) return after
  const whole = unlinked.size === 0 ? [] : redraw(after, [...unlinked])
  if (isRefusal(whole)) return whole
  const roots = new Set([...released].map((node) => linkedRoot(fold, node)!))
  const fields = roots.size === 0 ? [] : redraw(after, [...roots])
  if (isRefusal(fields)) return fields
  const drawn = changingWrites(after, [
    ...whole.filter((write) => !unlinked.has(write.node) || write.prop === "origin"),
    ...fields.filter((write) => released.has(write.node)),
  ])
  const relinked = [...unlinked].flatMap((root): Write[] =>
    drawn.some((write) => write.node === root && write.prop === "origin")
      ? []
      : [{ node: root, prop: "origin", value: propOf(after.nodes.get(root), "origin") }],
  )
  return unlinked.size === 0 && drawn.length === 0 ? undefined : { kept, drawn: [...drawn, ...relinked] }
}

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

type Writers = ReadonlyMap<NodeId, ReadonlyMap<WriteKey, Rev>>

export function writtenBy(fold: Doom, writers: Writers): Doom {
  if (writers.size === 0) return fold
  const revs = new Map(fold.revs)
  for (const [node, by] of writers) revs.set(node, new Map([...(fold.revs.get(node) ?? []), ...by]))
  return { ...fold, revs }
}

export type UndoBy = {
  readonly author: Author
  readonly once: string
  readonly measure: Measure
  readonly owned: ReadonlySet<Rev>
  readonly writers?: Writers
  readonly readBase?: Rev
  readonly runUndo?: RunUndo
  readonly variables?: VariablesOf
  readonly redraw?: Redraw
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

function runInverse(fold: Doom, run: Extract<Undoable, { readonly run: unknown }>, by: UndoBy): Undone {
  const writers: Writers = by.writers ?? new Map()
  const undone = invertRun(writtenBy(fold, writers), run.run, by.owned, run.started)
  const writes = undone.writes.map((write) => {
    const at = writers.get(write.node)?.get(write.prop)
    return at === undefined || write.base !== at
      ? write
      : { ...write, base: fold.revs.get(write.node)!.get(write.prop)! }
  })
  return { ...undone, writes }
}

function inverse(fold: Doom, undoable: Undoable, by: UndoBy): Undone & { readonly last: Doom } {
  const { owned } = by
  if ("step" in undoable)
    return { writes: invert(undoable.before, fold, undoable.step, owned), ...nothingStays, last: undoable.before }
  if ("run" in undoable) return { ...runInverse(fold, undoable, by), last: fold }
  return { writes: onStandingOnly(fold, undoable.pressed, owned), ...nothingStays, last: fold }
}

function marksWithFields(fold: Doom, writes: readonly Write[]): readonly Write[] {
  const fields = new Set(writes.map(({ node, prop }) => `${node}/${prop}`))
  return writes.filter(({ node, prop }) => {
    const cell = cellOf(prop)
    if (cell.kind !== "mark" || cell.field === blockMark) return true
    const held = cell.field.split(".")[0] as WriteKey
    const revs = fold.revs.get(node)
    return fields.has(`${node}/${held}`) || (revs?.get(held) ?? 0) <= (revs?.get(prop) ?? 0)
  })
}

function redrawn(fold: Doom, edit: Edit, by: UndoBy, was: LinkedBefore | undefined, last: Doom): Edit | Refusal {
  if (was === undefined || by.redraw === undefined) return edit
  const made = redrawnOver(
    fold,
    edit.writes,
    by.redraw,
    (writes) => landOn(fold, { ...edit, writes }),
    last,
    (root) => dataSince(fold, root, was),
    (root) => !was.mine(fold.revs.get(root)?.get("origin") ?? was.since) && dataSince(fold, root, was),
  )
  if (made === undefined || isRefusal(made)) return made ?? edit
  return { ...edit, writes: refitOver(fold, made.kept, made.drawn) }
}

export function undo(fold: Doom, undoable: Undoable, by: UndoBy): Undoing | Refusal {
  const { writes: restored, last, ...stays } = inverse(fold, undoable, by)
  const was = linkedBefore(fold, undoable, by.owned)
  const inverted = was === undefined ? restored : [...restored, ...keepsLink(fold, restored, was)]
  const edit = redrawn(
    fold,
    {
      once: by.once,
      author: by.author,
      writes: freeLineEnds(fold, marksWithFields(fold, inverted), by.measure, fold, last).map((write) =>
        blockRead(fold, write),
      ),
      ...(by.readBase === undefined ? {} : { readBase: by.readBase }),
      ...(by.runUndo === undefined ? {} : { runUndo: by.runUndo }),
    },
    by,
    was,
    last,
  )
  if (isRefusal(edit)) return edit
  if (edit.writes.length === 0) return { after: fold, edit, ...stays }
  const after = landOn(fold, edit)
  if (isRefusal(after)) return after
  const rebound = by.variables === undefined ? [] : reboundAfter(fold, edit.writes, after, by.variables)
  if (rebound.length === 0) return { after, edit, ...stays }
  const restyled = { ...edit, writes: [...edit.writes, ...rebound] }
  const again = landOn(fold, restyled)
  return isRefusal(again) ? again : { after: again, edit: restyled, ...stays }
}
