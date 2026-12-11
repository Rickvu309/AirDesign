import { sameValue } from "./changing-writes.js"
import { deckOf } from "./deck-of.js"
import { deckNode, descendantsOf, propOf } from "./doom-walk.js"
import type { Doom, Node, Write } from "./doom.js"
import type { NodeId } from "./ids.js"
import { cellOf } from "./cell-kinds.js"
import { holderOf } from "./read-write.js"
import { type Bound, type PropName, type WriteKey, props } from "./props.js"
import { isRefusal } from "./refusal.js"
import type { DeckValues } from "./deck-values.js"
import type { Theme } from "./theme.js"
import { boundValue, type Variables } from "./variables.js"

export type VariablesOf = (
  theme: Theme,
  size: { readonly w: number; readonly h: number },
  values?: DeckValues,
) => Variables

export type StaleBinding = {
  readonly node: NodeId
  readonly field: string
  readonly name: string
  readonly value: unknown
  readonly wanted: unknown
}

type Values = Readonly<Record<string, unknown>>

export function restyles(prop: WriteKey): boolean {
  const cell = cellOf(prop)
  return prop === "size" || cell.kind === "value" || holderOf(cell) === "theme"
}

const propOfField = (field: string): string => field.split(".")[0]!
const insideOf = (field: string): readonly string[] => field.split(".").slice(1)

export function fieldValue(values: unknown, field: string): unknown {
  let at = values
  for (const key of field.split(".")) {
    if (typeof at !== "object" || at === null || !Object.hasOwn(at, key)) return undefined
    at = (at as Values)[key]
  }
  return at
}

export function withValueAt(value: unknown, path: readonly string[], next: unknown): unknown {
  const [key, ...rest] = path
  if (key === undefined) return next
  if (Array.isArray(value)) return value.map((each, at) => (String(at) === key ? withValueAt(each, rest, next) : each))
  return { ...(value as Values), [key]: withValueAt((value as Values)[key], rest, next) }
}

const boundOf = (node: Node): Bound => propOf(node, "bound") ?? {}

function placedNodes(doom: Doom): readonly Node[] {
  const deck = deckNode(doom)
  return deck === undefined ? [] : descendantsOf(doom, deck.id)
}

export function staleBindings(
  doom: Doom,
  variables: Variables,
  expected?: ReadonlyMap<NodeId, Bound>,
): readonly StaleBinding[] {
  return placedNodes(doom).flatMap((node) => {
    const held = boundOf(node)
    const named = expected?.get(node.id)
    return Object.entries(named === undefined ? held : { ...held, ...named }).flatMap(([field, name]) => {
      const value = fieldValue(node, field)
      const wanted = boundValue(variables, name, field)
      return held[field] === name && sameValue(value, wanted) ? [] : [{ node: node.id, field, name, value, wanted }]
    })
  })
}

export function reboundWrites(doom: Doom, variables: Variables, only?: ReadonlySet<NodeId>): readonly Write[] {
  const next = new Map<string, Write>()
  for (const stale of staleBindings(doom, variables)) {
    if ((only !== undefined && !only.has(stale.node)) || stale.wanted === undefined) continue
    const prop = propOfField(stale.field)
    const key = `${stale.node} ${prop}`
    const held = next.get(key)?.value ?? (doom.nodes.get(stale.node) as Values)[prop]
    if (fieldValue({ [prop]: held }, stale.field) === undefined) continue
    next.set(key, {
      node: stale.node,
      prop: prop as PropName,
      value: withValueAt(held, insideOf(stale.field), stale.wanted),
    })
  }
  return [...next.values()].filter((write) => !isRefusal(props[write.prop as PropName].read(write.value)))
}

export function healWrites(fold: Doom, variablesOf: VariablesOf, only?: ReadonlySet<NodeId>): readonly Write[] {
  const deck = deckNode(fold)
  if (deck?.theme === undefined || deck.size === undefined) return []
  const { theme, size, values } = deckOf(fold)
  const rebound = reboundWrites(fold, variablesOf(theme, size, values), only)
  const kept = [...new Set(rebound.map((write) => write.node))].flatMap((node): Write[] => {
    const bound = propOf(fold.nodes.get(node), "bound")
    const base = fold.revs.get(node)?.get("bound")
    return bound === undefined || base === undefined ? [] : [{ node, prop: "bound", value: bound, base }]
  })
  return rebound.length === 0 ? [] : [...rebound, ...kept]
}

const restyling = (doom: Doom, write: Write): boolean =>
  doom.nodes.get(write.node)?.type === "deck" && restyles(write.prop)

export function reboundAfter(
  fold: Doom,
  writes: readonly Write[],
  after: Doom,
  variablesOf: VariablesOf,
): readonly Write[] {
  const restyled = writes.some((write) => restyling(fold, write))
  const rebinding = new Set(writes.flatMap((write) => (write.prop === "bound" ? [write.node] : [])))
  if (!restyled && rebinding.size === 0) return []
  const { theme, size, values } = deckOf(after)
  return reboundWrites(after, variablesOf(theme, size, values), restyled ? undefined : rebinding).map((write) => {
    const base =
      props[write.prop as PropName].conflict === "base" ? fold.revs.get(write.node)?.get(write.prop) : undefined
    return base === undefined ? write : { ...write, base }
  })
}

export function unboundWrites(fold: Doom, writes: readonly Write[]): readonly Write[] {
  const bound = new Map<NodeId, Bound>()
  const values = new Map<NodeId, Values>()
  const dropped = new Set<NodeId>()
  const rebinding = new Set(writes.flatMap((write) => (write.prop === "bound" ? [write.node] : [])))
  for (const write of writes) {
    const node = fold.nodes.get(write.node)
    if (!rebinding.has(write.node) && propOf(node, "bound") === undefined) continue
    const held = bound.get(write.node) ?? (node === undefined ? {} : boundOf(node))
    if (write.prop === "bound") {
      bound.set(write.node, (write.value ?? {}) as Bound)
      dropped.delete(write.node)
      continue
    }
    const now = values.get(write.node) ?? ((node ?? {}) as Values)
    values.set(write.node, { ...now, [write.prop]: write.value })
    const kept = Object.entries(held).filter(
      ([field]) =>
        propOfField(field) !== write.prop ||
        sameValue(fieldValue(now, field), fieldValue({ [write.prop]: write.value }, field)),
    )
    if (kept.length === Object.keys(held).length) continue
    bound.set(write.node, Object.fromEntries(kept))
    dropped.add(write.node)
  }
  return [...dropped].map((node) => {
    const left = bound.get(node)!
    return { node, prop: "bound", value: Object.keys(left).length === 0 ? null : left }
  })
}
