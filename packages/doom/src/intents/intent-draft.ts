import type { Measure } from "../layout/measure.js"
import { type OrderKey, orderKeyBetween } from "../model/order-key.js"
import type { IntentRefusal } from "./intent-read.js"
import type { NodeId, Rev } from "../model/ids.js"
import { type PropName, props } from "../model/props.js"
import type { FieldFault } from "../model/read-kit.js"
import type { Refusal } from "../model/refusal.js"
import type { Node, Doom, Write } from "../model/doom.js"
import { type Box, childrenOf, isLive, parentOf } from "../model/doom-walk.js"
import type { Props } from "../model/props.js"
import type { Natural } from "../model/picture-crop.js"
import type { PlacementRules } from "./placement-rules.js"
import { type LookVerb, type NodeKind, unfitField } from "../model/kind-fields.js"
import { applyStep } from "../history/apply-edit.js"
import { rev } from "../model/ids.js"
import { isRefusal } from "../model/refusal.js"
import { onTop } from "../history/view-of.js"

export type Values = { readonly [K in PropName]?: Props[K] }
export type Reading = {
  readonly read?: Doom
  readonly boxes?: ReadonlyMap<NodeId, Box>
  readonly pictures?: ReadonlyMap<string, Natural>
  readonly measure?: Measure
  readonly bake?: (frame: NodeId) => readonly Write[]
  readonly drawn?: ReadonlyMap<NodeId, ReadonlySet<Rev>>
}
export type Draft = {
  readonly doom: Doom
  readonly mint: () => NodeId
  readonly placement: PlacementRules
  readonly reading: Reading
  readonly writes: Write[]
  readonly tails: Map<NodeId, OrderKey | null>
}

export class Stop extends Error {
  readonly refusal: Omit<IntentRefusal, "change" | "at">
  constructor(refusal: Omit<IntentRefusal, "change" | "at">) {
    super(refusal.refused)
    this.refusal = refusal
  }
}

export function stop(
  refused: Refusal["refused"],
  node?: NodeId,
  field?: string,
  fault?: FieldFault,
  expect?: IntentRefusal["expect"],
): never {
  throw new Stop({
    refused,
    ...(node === undefined ? {} : { node }),
    ...(field === undefined ? {} : { field }),
    ...(fault === undefined ? {} : { fault }),
    ...(expect === undefined ? {} : { expect }),
  })
}

export function fitKind(verb: LookVerb, kind: NodeKind, look: object, node?: NodeId): void {
  const field = unfitField(verb, kind, look)
  if (field !== undefined)
    throw new Stop({ refused: "shape", ...(node === undefined ? {} : { node }), field, fault: "unknown", kind })
}

export function onwards(draft: Draft): Draft {
  const applied = applyStep(draft.doom, {
    ...onTop(draft.doom, { once: "draft", author: { kind: "person", id: "draft" }, writes: draft.writes }),
    rev: rev(draft.doom.rev + 1),
  })
  if (isRefusal(applied)) throw new Stop(applied)
  return {
    ...draft,
    doom: applied,
    reading: { ...draft.reading, read: draft.reading.read ?? draft.doom },
    tails: new Map(),
  }
}

export const draftOf = (doom: Doom, mint: () => NodeId, placement: PlacementRules, reading: Reading = {}): Draft => ({
  doom,
  mint,
  placement,
  reading,
  writes: [],
  tails: new Map(),
})

export function living(draft: Draft, id: NodeId, field?: string): Node {
  const node = draft.doom.nodes.get(id)
  return isLive(node) ? node : stop("missing", id, field)
}

function keyOf(doom: Doom, id: NodeId | undefined): OrderKey | null {
  const node = id === undefined ? undefined : doom.nodes.get(id)
  return (node === undefined ? undefined : (parentOf(node)?.at as OrderKey | undefined)) ?? null
}

function lastKeyIn(draft: Draft, parent: NodeId): OrderKey | null {
  if (draft.tails.has(parent)) return draft.tails.get(parent) ?? null
  const last = childrenOf(draft.doom, parent).at(-1)
  return keyOf(draft.doom, last?.id)
}

export function nextKey(draft: Draft, parent: NodeId): OrderKey {
  const key = orderKeyBetween(lastKeyIn(draft, parent), null)
  draft.tails.set(parent, key)
  return key
}

export function keysAfter(
  draft: Draft,
  parent: NodeId,
  previous: NodeId | null,
  count: number,
  leaving: ReadonlySet<NodeId> = new Set(),
): readonly OrderKey[] {
  const siblings = childrenOf(draft.doom, parent).filter((node) => !leaving.has(node.id))
  const index = previous === null ? -1 : siblings.findIndex((node) => node.id === previous)
  if (previous !== null && index < 0) stop("missing", previous, "after")
  const low = index < 0 ? null : keyOf(draft.doom, siblings[index]?.id)
  const nextKeyed = keyOf(draft.doom, siblings[index + 1]?.id)
  const high = low !== null && nextKeyed !== null && low >= nextKeyed ? null : nextKeyed
  const keys: OrderKey[] = []
  let before = low
  for (let made = 0; made < count; made += 1) {
    before = orderKeyBetween(before, high)
    keys.push(before)
  }
  return keys
}

export function put(draft: Draft, node: NodeId, values: Values, fresh = false): void {
  const seen = draft.reading.read ?? draft.doom
  for (const key of Object.keys(values) as PropName[]) {
    const value = values[key]
    if (value === undefined) continue
    const base = fresh || props[key].conflict !== "base" ? undefined : seen.revs.get(node)?.get(key)
    draft.writes.push({ node, prop: key, value, ...(base === undefined ? {} : { base }) })
  }
}

export function add(
  draft: Draft,
  node: NodeId,
  type: "slideRow" | "slide" | "frame" | "shape",
  parent: NodeId,
  values: Values,
  key: OrderKey = nextKey(draft, parent),
): NodeId {
  draft.writes.push({ node, prop: "type", value: type }, { node, prop: "parent", value: { id: parent, at: key } })
  put(draft, node, values, true)
  return node
}

export const create = (draft: Draft, type: "frame" | "shape", parent: NodeId, values: Values): NodeId =>
  add(draft, draft.mint(), type, parent, values)
