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

export function shownDiff(one: doom.Doom, two: doom.Doom): string | undefined {
  for (const [node, value] of one.nodes) {
    const other = two.nodes.get(node)
    if (other === undefined) {
      if (isShown(one, node)) return `${node} missing`
      continue
    }
    if (!isShown(one, node) && !isShown(two, node)) continue
    if (!doom.sameValue(withoutRev(value), withoutRev(other)))
      return `${node}: ${JSON.stringify(value)} vs ${JSON.stringify(other)}`
  }
  for (const node of two.nodes.keys()) if (!one.nodes.has(node) && isShown(two, node)) return `${node} extra`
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

export function strayChange(before: doom.Doom, after: doom.Doom, written: ReadonlySet<string>): string | undefined {
  for (const node of new Set([...before.nodes.keys(), ...after.nodes.keys()])) {
    const was = (before.nodes.get(node) ?? {}) as Record<string, unknown>
    const now = (after.nodes.get(node) ?? {}) as Record<string, unknown>
    for (const prop of new Set([...Object.keys(was), ...Object.keys(now)])) {
      if (prop === "rev" || written.has(`${node}/${prop}`)) continue
      if (!doom.sameValue(was[prop], now[prop]))
        return `${node}/${prop}: ${JSON.stringify(was[prop])} -> ${JSON.stringify(now[prop])}`
    }
  }
  return undefined
}
