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
  "write-kept":
    "A value a person or agent set on a layer is still there unless someone set that field again or it was undone, also when the same edit changed the block's data.",
  "binding-kept":
    "A field bound to a style variable stays bound across a data change or a style switch, unless that edit set it by hand or the new drawing does not bind it, and once every tab settles it shows its variable's value.",
  "copy-keeps-source": "A duplicate or a paste leaves every layer it copied as it was.",
  "restyle-redraws":
    "A style switch redraws every linked block that a redraw of its own under the new style would change.",
} as const

export type Rule = keyof typeof rules

export type Finding = {
  readonly rule: Rule
  readonly kind?: string
  readonly field?: string
  readonly detail: string
  readonly step: number
}

export type Miss = { readonly node: doom.NodeId; readonly field: string; readonly detail: string }

export type Tracked = {
  readonly what: string
  readonly pressed: boolean
  kept: boolean
  excused: boolean
}

export function isShown(fold: doom.Doom, node: doom.NodeId): boolean {
  const value = fold.nodes.get(node)
  if (value === undefined) return false
  const parent = doom.parentOf(value)
  if (parent === undefined) return true
  if (parent === null) return false
  return isShown(fold, parent.id)
}

const within = (fold: doom.Doom, node: doom.NodeId, set: ReadonlySet<doom.NodeId>): boolean => {
  for (let at: doom.NodeId | undefined = node, hops = 0; at !== undefined && hops <= fold.nodes.size; hops += 1) {
    if (set.has(at)) return true
    at = doom.parentOf(fold.nodes.get(at))?.id
  }
  return false
}

export const changedFields = (one: object, two: object): readonly string[] => {
  const was = one as Record<string, unknown>
  const now = two as Record<string, unknown>
  return [...new Set([...Object.keys(was), ...Object.keys(now)])]
    .toSorted()
    .filter((prop) => prop !== "rev" && !doom.sameValue(was[prop] ?? null, now[prop] ?? null))
    .map((prop) => keyed(prop, was[prop], now[prop]))
}

export function* shownDiffs(
  one: doom.Doom,
  two: doom.Doom,
  skipped: ReadonlySet<doom.NodeId> = new Set(),
): Generator<Miss> {
  for (const [node, value] of one.nodes) {
    if (skipped.size > 0 && (within(one, node, skipped) || within(two, node, skipped))) continue
    const other = two.nodes.get(node)
    if (other === undefined) {
      if (isShown(one, node)) yield { node, field: "parent", detail: `${node} missing` }
      continue
    }
    if (!isShown(one, node) && !isShown(two, node)) continue
    for (const field of changedFields(value, other))
      yield { node, field, detail: `${node}: ${JSON.stringify(value)} vs ${JSON.stringify(other)}` }
  }
  for (const node of two.nodes.keys())
    if (!one.nodes.has(node) && isShown(two, node) && !within(two, node, skipped))
      yield { node, field: "parent", detail: `${node} extra` }
}

export const shownDiff = (one: doom.Doom, two: doom.Doom, skipped?: ReadonlySet<doom.NodeId>): Miss | undefined =>
  shownDiffs(one, two, skipped).next().value ?? undefined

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

export function* strayChanges(before: doom.Doom, after: doom.Doom, written: ReadonlySet<string>): Generator<Miss> {
  for (const node of new Set([...before.nodes.keys(), ...after.nodes.keys()])) {
    const was = (before.nodes.get(node) ?? {}) as Record<string, unknown>
    const now = (after.nodes.get(node) ?? {}) as Record<string, unknown>
    const moved = written.has(`${node}/parent`)
    for (const prop of new Set([...Object.keys(was), ...Object.keys(now)])) {
      if (prop === "rev" || prop === "id" || written.has(`${node}/${prop}`)) continue
      if (cellDiff(node, prop, was[prop], now[prop], moved) !== undefined)
        yield {
          node,
          field: prop,
          detail: `${node}/${prop}: ${JSON.stringify(was[prop])} -> ${JSON.stringify(now[prop])}`,
        }
    }
  }
}

export const strayChange = (...args: Parameters<typeof strayChanges>): Miss | undefined =>
  strayChanges(...args).next().value ?? undefined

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
): Miss | undefined {
  const now = parentId(after, node)
  if (now === was || (was != null && !isShown(pressed, was))) return undefined
  return { node, field: "parent", detail: `${node}/parent: ${JSON.stringify(was)} -> ${JSON.stringify(now)}` }
}

const keyed = (prop: string, was: unknown, now: unknown) => {
  if (!plain(was) || !plain(now)) return prop
  const key = [...new Set([...Object.keys(was), ...Object.keys(now)])]
    .toSorted()
    .find((each) => !doom.sameValue(was[each] ?? null, now[each] ?? null))
  return key === undefined ? prop : `${prop}.${key}`
}

function cellDiff(node: doom.NodeId, prop: string, was: unknown, now: unknown, elsewhere: boolean): Miss | undefined {
  const same =
    prop === "box" && elsewhere
      ? doom.sameValue(placeless(boxOf(was)), placeless(boxOf(now)))
      : doom.sameValue(was ?? null, now ?? null)
  return same
    ? undefined
    : {
        node,
        field: keyed(
          prop,
          prop === "box" && elsewhere ? placeless(boxOf(was)) : was,
          prop === "box" && elsewhere ? placeless(boxOf(now)) : now,
        ),
        detail: `${node}/${prop}: ${JSON.stringify(now)}, was ${JSON.stringify(was)}`,
      }
}

const deletedBy = (pressed: doom.Doom, node: doom.NodeId, theirs: Theirs) =>
  parentId(pressed, node) === null && theirs(node, "parent")

const changedBy = (pressed: doom.Doom, node: doom.NodeId, theirs: Theirs) =>
  [...(pressed.revs.get(node)?.keys() ?? [])].some((prop) => theirs(node, prop))

const linkFields: ReadonlySet<string> = new Set(["origin", "bound"])

export function detachedSince(
  pressed: doom.Doom,
  folds: readonly doom.Doom[],
  root: doom.NodeId,
  theirs: Theirs,
): boolean {
  const inside = new Set(folds.flatMap((fold) => doom.descendantsOf(fold, root).map((node) => node.id)))
  return [root, ...inside].some((node) =>
    [...(pressed.revs.get(node)?.keys() ?? [])].some(
      (prop) => !linkFields.has(prop) && theirs(node, prop) && !doom.keptByHand(prop, node === root),
    ),
  )
}

function heldByBlock(made: Made, pressed: doom.Doom, node: doom.NodeId, theirs: Theirs): boolean {
  const roots = new Set(
    made.writes.flatMap((write) => (write.prop === "origin" && write.value != null ? [write.node] : [])),
  )
  const frames: doom.NodeId[] = []
  for (let at = parentId(pressed, node), hops = 0; at != null && hops <= pressed.nodes.size; hops += 1) {
    if (made.before.nodes.has(at)) return false
    frames.push(at)
    if (roots.has(at)) break
    at = parentId(pressed, at)
  }
  const root = frames.at(-1)
  if (root === undefined || !roots.has(root)) return false
  return frames.some((frame) =>
    [...(pressed.revs.get(frame)?.keys() ?? [])].some(
      (prop) => theirs(frame, prop) && !(frame === root && prop === "origin"),
    ),
  )
}

export function* unrestoredAll(made: Made, pressed: doom.Doom, after: doom.Doom): Generator<Miss> {
  const at = pressed.onces.get(made.once)
  if (at === undefined) return
  const theirs: Theirs = (node, prop) => {
    const rev = pressed.revs.get(node)?.get(prop as doom.WriteKey)
    return rev !== undefined && rev > made.seen && rev !== at
  }
  for (const node of new Set(made.writes.map((write) => write.node))) {
    const was = made.before.nodes.get(node) as Record<string, unknown> | undefined
    if (was === undefined) {
      const inside = [node, ...doom.descendantsOf(pressed, node).map((each) => each.id)]
      if (
        isShown(after, node) &&
        !inside.some((each) => changedBy(pressed, each, theirs)) &&
        !heldByBlock(made, pressed, node, theirs)
      )
        yield { node, field: "parent", detail: `${node} made by the edit still shows` }
      continue
    }
    if (deletedBy(pressed, node, theirs)) continue
    const wrote = new Set<string>(made.writes.flatMap((write) => (write.node === node ? [write.prop] : [])))
    const later: Theirs = (each, prop) => (pressed.revs.get(each)?.get(prop as doom.WriteKey) ?? 0) > at
    const unlinked = was.origin !== undefined && detachedSince(pressed, [made.before, pressed, after], node, later)
    const back = (prop: string) => wrote.has(prop) && !theirs(node, prop) && !(prop === "origin" && unlinked)
    const place = placeOf(node, parentId(back("parent") ? made.before : pressed, node), pressed, after)
    if (place !== undefined) yield place
    const frames = new Set([made.before, pressed, after].map((fold) => parentId(fold, node)))
    const then = (pressed.nodes.get(node) ?? {}) as Record<string, unknown>
    const now = (after.nodes.get(node) ?? {}) as Record<string, unknown>
    for (const prop of new Set([...Object.keys(was), ...Object.keys(then), ...Object.keys(now)])) {
      if (prop === "rev" || prop === "parent") continue
      if (prop === "bound") {
        yield* boundsBack(node, was, then, now, (field) => {
          const owner = field.split(".")[0]!
          return !theirs(node, owner) && (wrote.has(owner) || back("bound"))
        })
        continue
      }
      const differs = cellDiff(node, prop, back(prop) ? was[prop] : then[prop], now[prop], frames.size > 1)
      if (differs !== undefined) yield differs
    }
  }
}

type Fields = Record<string, unknown>

function* boundsBack(
  node: doom.NodeId,
  was: Fields,
  then: Fields,
  now: Fields,
  restores: (field: string) => boolean,
): Generator<Miss> {
  const bound = (value: unknown) => (value ?? {}) as Fields
  const [before, pressed, after] = [bound(was.bound), bound(then.bound), bound(now.bound)]
  for (const field of new Set([...Object.keys(before), ...Object.keys(pressed), ...Object.keys(after)])) {
    const wanted = (restores(field) ? before : pressed)[field]
    if (!doom.sameValue(wanted ?? null, after[field] ?? null))
      yield {
        node,
        field: `bound.${field}`,
        detail: `${node}/bound.${field}: ${JSON.stringify(after[field] ?? null)}, was ${JSON.stringify(wanted ?? null)}`,
      }
  }
}

export const unrestored = (made: Made, pressed: doom.Doom, after: doom.Doom): Miss | undefined =>
  unrestoredAll(made, pressed, after).next().value ?? undefined

export type Stays = {
  readonly kept: readonly doom.NodeId[]
  readonly left: readonly doom.NodeId[]
  readonly waiting: readonly doom.NodeId[]
}

export function* runUnrestoredAll(
  edits: readonly doom.RunEdit[],
  stays: Stays,
  log: readonly doom.Landed[],
  pressed: doom.Doom,
  after: doom.Doom,
): Generator<Miss> {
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
  const made = new Set(
    [...first.values()].flatMap(({ cell }) =>
      cell.key === "parent" && (cell.value ?? null) === null && cell.rev === null ? [cell.node] : [],
    ),
  )
  for (const [name, { cell }] of first) {
    const node = cell.node
    if (within(pressed, node, whole) || theirs(node, cell.key) || deletedBy(pressed, node, theirs)) continue
    if (made.has(node) && cell.key !== "parent" && !isShown(after, node)) continue
    const now = after.nodes.get(node) as Record<string, unknown> | undefined
    if (cell.key === "origin" && cell.value !== null && detachedSince(pressed, [pressed, after], node, theirs)) continue
    if (cell.key === "parent") {
      if (made.has(node)) {
        if (isShown(after, node)) yield { node, field: "parent", detail: `${node} made by the run still shows` }
        continue
      }
      const was = (cell.value as { readonly id: doom.NodeId } | null)?.id ?? null
      const place = left.has(node) ? undefined : placeOf(node, was, pressed, after)
      if (place !== undefined) yield place
      continue
    }
    if (cell.key === "bound") {
      for (const differs of boundsBack(
        node,
        { bound: cell.value },
        (pressed.nodes.get(node) ?? {}) as Record<string, unknown>,
        now ?? {},
        (field) => !theirs(node, field.split(".")[0]!),
      ))
        yield { ...differs, detail: `${name} not put back: ${differs.detail}` }
      continue
    }
    const elsewhere = left.has(node) || parentId(pressed, node) !== parentId(after, node) || theirs(node, "parent")
    const differs = cellDiff(node, cell.key, cell.value, now?.[cell.key], elsewhere)
    if (differs !== undefined) yield { ...differs, detail: `${name} not put back: ${differs.detail}` }
  }
}

export const runUnrestored = (...args: Parameters<typeof runUnrestoredAll>): Miss | undefined =>
  runUnrestoredAll(...args).next().value ?? undefined

export type Hand = {
  readonly node: doom.NodeId
  readonly prop: string
  readonly value: unknown
  readonly keys?: readonly string[]
}

export type Landing = {
  readonly once: string
  readonly rev: number
  readonly kind: "undo" | "redraw" | "restyle" | "copy" | "edit"
  readonly written: ReadonlySet<string>
  readonly hand: ReadonlySet<string>
  readonly root?: doom.NodeId
  readonly detached: ReadonlySet<doom.NodeId>
}

export type Lost = { readonly kind?: string; readonly field: string; readonly detail: string }

export const cell = (node: doom.NodeId, prop: string) => `${node}/${prop}`

const valueOf = (fold: doom.Doom, node: doom.NodeId, prop: string): unknown =>
  (fold.nodes.get(node) as Record<string, unknown> | undefined)?.[prop]

const sameSet = (prop: string, one: unknown, two: unknown) =>
  prop === "parent"
    ? ((one as { id?: unknown } | null)?.id ?? null) === ((two as { id?: unknown } | null)?.id ?? null)
    : doom.sameValue(one ?? null, two ?? null)

const plain = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export function handOf(fold: doom.Doom, write: doom.Write): Hand | undefined {
  if (write.prop === "bound") return undefined
  const was = valueOf(fold, write.node, write.prop)
  if (doom.sameValue(was ?? null, write.value ?? null)) return undefined
  const hand = { node: write.node, prop: write.prop, value: write.value }
  if (write.prop === "parent" || !plain(was) || !plain(write.value)) return hand
  const now = write.value
  const keys = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter(
    (key) => !doom.sameValue(was[key] ?? null, now[key] ?? null),
  )
  return { ...hand, keys }
}

export const handsOf = (fold: doom.Doom, writes: readonly doom.Write[]): readonly Hand[] =>
  writes.flatMap((write) => handOf(fold, write) ?? [])

const picked = (write: Hand, value: unknown) =>
  write.keys === undefined || !plain(value)
    ? value
    : Object.fromEntries(write.keys.map((key) => [key, value[key] ?? null]))

const missed = (fold: doom.Doom, write: Hand) =>
  isShown(fold, write.node) &&
  !sameSet(write.prop, picked(write, write.value), picked(write, valueOf(fold, write.node, write.prop)))

const lostField = (fold: doom.Doom, write: Hand) =>
  write.prop === "parent"
    ? "parent"
    : keyed(write.prop, picked(write, write.value), picked(write, valueOf(fold, write.node, write.prop)))

const shown = (value: unknown) => JSON.stringify(value) ?? "nothing"

export function handLost(hand: readonly Hand[], after: doom.Doom): Lost | undefined {
  const write = hand.find((each) => missed(after, each))
  return write === undefined
    ? undefined
    : {
        field: lostField(after, write),
        detail: `${cell(write.node, write.prop)} is ${shown(valueOf(after, write.node, write.prop))}, set to ${shown(write.value)}`,
      }
}

const overDetach = (last: Landing, landings: readonly Landing[]) =>
  last.root !== undefined && landings.some((landing) => landing.rev < last.rev && landing.detached.has(last.root!))

export function handOverwritten(
  hand: readonly Hand[],
  at: Landing,
  landings: readonly Landing[],
  final: doom.Doom,
): Lost | undefined {
  const lost = hand.flatMap((write) => {
    if (!missed(final, write)) return []
    const name = cell(write.node, write.prop)
    const later = landings.filter((landing) => landing.rev > at.rev && landing.written.has(name))
    if (later.length === 0 || later.some((landing) => landing.kind === "undo" || landing.hand.has(name))) return []
    return [{ write, name, last: later.at(-1)! }]
  })
  const first = lost[0]
  if (first === undefined) return undefined
  const by = first.last.kind === "restyle" ? "redraw" : first.last.kind
  const shape = `${at.kind === "redraw" ? "call-then" : "later"}-${by}`
  return {
    kind: overDetach(first.last, landings) ? `${shape}-over-detach` : shape,
    field: lostField(final, first.write),
    detail: lost
      .map(
        ({ write, name, last }) =>
          `${name} set to ${shown(write.value)} by ${at.once} is ${shown(valueOf(final, write.node, write.prop))} after ${last.once}`,
      )
      .join("; "),
  }
}

type Bindings = Readonly<Record<string, string>>

const fieldOf = (value: unknown, field: string): unknown =>
  field
    .split(".")
    .reduce<unknown>(
      (at, key) => (typeof at === "object" && at !== null ? (at as Record<string, unknown>)[key] : undefined),
      value,
    )

export function unbound(
  before: doom.Doom,
  after: doom.Doom,
  nodes: Iterable<doom.NodeId>,
  hand: ReadonlySet<string>,
  drawn: (node: doom.NodeId) => Bindings | undefined,
): Miss | undefined {
  for (const node of nodes) {
    if (!isShown(after, node)) continue
    const was: Bindings = doom.propOf(before.nodes.get(node), "bound") ?? {}
    const now: Bindings = doom.propOf(after.nodes.get(node), "bound") ?? {}
    const wanted = drawn(node)
    for (const [field, name] of Object.entries(was)) {
      if (now[field] !== undefined || hand.has(cell(node, field.split(".")[0]!))) continue
      if (wanted !== undefined && wanted[field] === undefined) continue
      return {
        node,
        field,
        detail: `${node} (${String(doom.propOf(after.nodes.get(node), "name"))}) ${field} was bound to ${name}, now ${shown(fieldOf(after.nodes.get(node), field))} and unbound`,
      }
    }
  }
  return undefined
}
