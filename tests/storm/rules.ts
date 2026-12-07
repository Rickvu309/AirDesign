import * as doom from "@airdesign/doom"

export const rules = {
  "never-throws": "Nothing throws.",
  "copy-never-goes-back": "A page's server copy never goes back.",
  "view-computes": "view() is computable.",
  settles: "Everything settles within 4,000 events once faults stop.",
  "queues-drain": "Queues drain once faults stop.",
  "copies-converge":
    "Once faults stop, every page has the server's revision, and view() equals the server deck on every shown layer.",
  "edits-kept":
    "Every edit a person pushed that was kept on the device, or pushed before a polite reload, either landed or produced a notice.",
  "undo-redo": "Undo then redo returns the same deck, except a redo that skips a move into a layer someone deleted.",
  "reload-keeps": "A reload never changes the deck.",
  "run-undo-own": "A run's undo changes only what that run wrote.",
  "undo-restores":
    "An accepted undo puts every layer the edit touched back as it was before the edit, except what someone else changed since.",
  "run-undo-restores":
    "An accepted run undo puts back every value the run wrote, except what someone else changed since or a layer it names as staying.",
  "undo-drains": "A refused undo does not block the undos below it: a second press is not refused the same way.",
} as const

export type Rule = keyof typeof rules

export type Finding = {
  readonly rule: Rule
  readonly detail: string
  readonly step: number
}

export type Tracked = {
  readonly what: string
  readonly pressed: boolean
  kept: boolean
  excused: boolean
}

export function isShown(fold: doom.Doom, node: doom.NodeId): boolean {
  const value = fold.nodes.get(node)
  const parent = value === undefined ? undefined : doom.parentOf(value)
  if (parent === undefined) return true
  if (parent === null) return false
  return isShown(fold, parent.id)
}

const withoutRev = (value: object): object => {
  const { rev: _rev, ...rest } = value as { readonly rev?: unknown }
  return rest
}

const within = (fold: doom.Doom, node: doom.NodeId, set: ReadonlySet<doom.NodeId>): boolean => {
  for (let at: doom.NodeId | undefined = node, hops = 0; at !== undefined && hops <= fold.nodes.size; hops += 1) {
    if (set.has(at)) return true
    at = doom.parentOf(fold.nodes.get(at))?.id
  }
  return false
}

export function shownDiff(
  one: doom.Doom,
  two: doom.Doom,
  skipped: ReadonlySet<doom.NodeId> = new Set(),
): string | undefined {
  for (const [node, value] of one.nodes) {
    if (skipped.size > 0 && (within(one, node, skipped) || within(two, node, skipped))) continue
    const other = two.nodes.get(node)
    if (other === undefined) {
      if (isShown(one, node)) return `${node} missing`
      continue
    }
    if (!isShown(one, node) && !isShown(two, node)) continue
    if (!doom.sameValue(withoutRev(value), withoutRev(other)))
      return `${node}: ${JSON.stringify(value)} vs ${JSON.stringify(other)}`
  }
  for (const node of two.nodes.keys())
    if (!one.nodes.has(node) && isShown(two, node) && !within(two, node, skipped)) return `${node} extra`
  return undefined
}

export function lostEdits(
  tracked: ReadonlyMap<string, Tracked>,
  landed: ReadonlyMap<string, unknown>,
  told: ReadonlySet<string>,
): string[] {
  const lost: string[] = []
  for (const [once, entry] of tracked) {
    if (entry.pressed || !entry.kept || entry.excused || landed.has(once) || told.has(once)) continue
    lost.push(`${entry.what} ${once}`)
  }
  return lost
}

export function redoSkipsDeletedLayer(before: doom.Doom, undoWrites: readonly doom.Write[]): boolean {
  return undoWrites.some((write) => !isShown(before, write.node))
}

export function skippedMoves(before: doom.Doom, undoWrites: readonly doom.Write[]): ReadonlySet<doom.NodeId> {
  return new Set(
    undoWrites.flatMap((write) => (write.prop === "parent" && !isShown(before, write.node) ? [write.node] : [])),
  )
}

export function strayChange(before: doom.Doom, after: doom.Doom, written: ReadonlySet<string>): string | undefined {
  for (const node of new Set([...before.nodes.keys(), ...after.nodes.keys()])) {
    const was = (before.nodes.get(node) ?? {}) as Record<string, unknown>
    const now = (after.nodes.get(node) ?? {}) as Record<string, unknown>
    const moved = written.has(`${node}/parent`)
    for (const prop of new Set([...Object.keys(was), ...Object.keys(now)])) {
      if (prop === "rev" || written.has(`${node}/${prop}`)) continue
      if (cellDiff(node, prop, was[prop], now[prop], moved) !== undefined)
        return `${node}/${prop}: ${JSON.stringify(was[prop])} -> ${JSON.stringify(now[prop])}`
    }
  }
  return undefined
}

export type Made = {
  readonly once: string
  readonly before: doom.Doom
  readonly seen: number
  readonly writes: readonly doom.Write[]
}

type Theirs = (node: doom.NodeId, prop: string) => boolean

const parentId = (fold: doom.Doom, node: doom.NodeId) => {
  const parent = doom.parentOf(fold.nodes.get(node))
  return parent === undefined ? undefined : (parent?.id ?? null)
}

const boxOf = (value: unknown) =>
  (value ?? { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false }) as Record<string, unknown>

const placeless = ({ x: _x, y: _y, rotation: _rotation, ...rest }: Record<string, unknown>) => rest

function placeOf(
  node: doom.NodeId,
  was: doom.NodeId | null | undefined,
  pressed: doom.Doom,
  after: doom.Doom,
): string | undefined {
  const now = parentId(after, node)
  if (now === was || (was != null && !isShown(pressed, was))) return undefined
  return `${node}/parent: ${JSON.stringify(was)} -> ${JSON.stringify(now)}`
}

function cellDiff(node: doom.NodeId, prop: string, was: unknown, now: unknown, elsewhere: boolean) {
  const same =
    prop === "box" && elsewhere
      ? doom.sameValue(placeless(boxOf(was)), placeless(boxOf(now)))
      : doom.sameValue(was ?? null, now ?? null)
  return same ? undefined : `${node}/${prop}: ${JSON.stringify(now)}, was ${JSON.stringify(was)}`
}

const deletedBy = (pressed: doom.Doom, node: doom.NodeId, theirs: Theirs) =>
  parentId(pressed, node) === null && theirs(node, "parent")

const changedBy = (pressed: doom.Doom, node: doom.NodeId, theirs: Theirs) =>
  [...(pressed.revs.get(node)?.keys() ?? [])].some((prop) => theirs(node, prop))

export function unrestored(made: Made, pressed: doom.Doom, after: doom.Doom): string | undefined {
  const at = pressed.onces.get(made.once)
  if (at === undefined) return undefined
  const theirs: Theirs = (node, prop) => {
    const rev = pressed.revs.get(node)?.get(prop as doom.WriteKey)
    return rev !== undefined && rev > made.seen && rev !== at
  }
  for (const node of new Set(made.writes.map((write) => write.node))) {
    const was = made.before.nodes.get(node) as Record<string, unknown> | undefined
    if (was === undefined) {
      if (isShown(after, node) && !changedBy(pressed, node, theirs)) return `${node} made by the edit still shows`
      continue
    }
    if (deletedBy(pressed, node, theirs)) continue
    const wrote = new Set<string>(made.writes.flatMap((write) => (write.node === node ? [write.prop] : [])))
    const back = (prop: string) => wrote.has(prop) && !theirs(node, prop)
    const place = placeOf(node, parentId(back("parent") ? made.before : pressed, node), pressed, after)
    if (place !== undefined) return place
    const frames = new Set([made.before, pressed, after].map((fold) => parentId(fold, node)))
    const then = (pressed.nodes.get(node) ?? {}) as Record<string, unknown>
    const now = (after.nodes.get(node) ?? {}) as Record<string, unknown>
    for (const prop of new Set([...Object.keys(was), ...Object.keys(then), ...Object.keys(now)])) {
      if (prop === "rev" || prop === "parent") continue
      const differs = cellDiff(node, prop, back(prop) ? was[prop] : then[prop], now[prop], frames.size > 1)
      if (differs !== undefined) return differs
    }
  }
  return undefined
}

export type Stays = {
  readonly kept: readonly doom.NodeId[]
  readonly left: readonly doom.NodeId[]
  readonly waiting: readonly doom.NodeId[]
}

export function runUnrestored(
  edits: readonly doom.RunEdit[],
  stays: Stays,
  log: readonly doom.Landed[],
  pressed: doom.Doom,
  after: doom.Doom,
): string | undefined {
  const mine = new Set<number>(edits.map((edit) => edit.rev))
  const first = new Map<string, { readonly cell: doom.Replaced; readonly rev: number }>()
  for (const edit of edits)
    for (const cell of edit.replaced) {
      const name = `${cell.node}/${cell.key}`
      if (!first.has(name)) first.set(name, { cell, rev: edit.rev })
    }
  const began = edits[0]?.rev ?? pressed.rev
  const others = new Set<string>()
  for (const edit of log) {
    if (mine.has(edit.rev)) continue
    for (const write of edit.writes) {
      const name = `${write.node}/${write.prop}`
      if (edit.rev > (first.get(name)?.rev ?? began)) others.add(name)
    }
  }
  const theirs: Theirs = (node, prop) => others.has(`${node}/${prop}`)
  const whole = new Set([...stays.kept, ...stays.waiting])
  const left = new Set(stays.left)
  for (const [name, { cell }] of first) {
    const node = cell.node
    if (whole.has(node) || theirs(node, cell.key) || deletedBy(pressed, node, theirs)) continue
    const now = after.nodes.get(node) as Record<string, unknown> | undefined
    if (cell.key === "parent") {
      if (cell.value === undefined) {
        if (isShown(after, node)) return `${node} made by the run still shows`
        continue
      }
      const was = (cell.value as { readonly id: doom.NodeId } | null)?.id ?? null
      const place = left.has(node) ? undefined : placeOf(node, was, pressed, after)
      if (place !== undefined) return place
      continue
    }
    const elsewhere = left.has(node) || parentId(pressed, node) !== parentId(after, node) || theirs(node, "parent")
    const differs = cellDiff(node, cell.key, cell.value, now?.[cell.key], elsewhere)
    if (differs !== undefined) return `${name} not put back: ${differs}`
  }
  return undefined
}
