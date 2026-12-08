import type { RevisionKey } from "./doom.js"
import { type NodeId, type Rev, readNodeId, readRev } from "./ids.js"
import { type NodeType, type PropName, accepts, nodeTypes, props } from "./props.js"
import { readEdit, readWriteKey } from "./read-write.js"
import { type Refusal, isRefusal, refuse } from "./refusal.js"
import type { Landed, Node, Run, Doom } from "./doom.js"
import { type Slot, parentOf, slotOrder } from "./doom-walk.js"

type Plain = Readonly<Record<string, unknown>>

const plain = (raw: unknown): Plain | undefined =>
  typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Plain) : undefined

export function foldToJson(doom: Doom): unknown {
  return {
    rev: doom.rev,
    nodes: recordOf(doom.nodes),
    revs: revsJson(doom.revs),
    onces: Object.fromEntries(doom.onces),
    runs: runsToJson(doom.runs),
  }
}

const taken = Object.fromEntries(
  nodeTypes.map((type) => [type, Object.fromEntries(accepts[type].map((name) => [name, true]))]),
) as Readonly<Record<NodeType, Readonly<Partial<Record<PropName, true>>>>>

function recordOf<V>(map: ReadonlyMap<string, V>): Record<string, V> {
  const out: Record<string, V> = {}
  for (const [key, value] of map) out[key] = value
  return out
}

function revsJson(all: Doom["revs"]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [node, revs] of all) out[node] = recordOf(revs)
  return out
}

function readNode(key: string, raw: unknown): Node | undefined {
  const found = plain(raw)
  if (found === undefined || found.id !== key || readNodeId(key) === undefined) return undefined
  const at = readRev(found.rev)
  const type = found.type
  if (at === undefined || typeof type !== "string" || !Object.hasOwn(taken, type)) return undefined
  const takes = taken[type as NodeType]
  const node: Record<string, unknown> = { id: found.id, rev: at, type }
  for (const name in found) {
    if (!Object.hasOwn(found, name) || name === "id" || name === "rev" || name === "type") continue
    if (!Object.hasOwn(takes, name)) return undefined
    const read = props[name as PropName].read(found[name])
    if (isRefusal(read)) return undefined
    node[name] = read
  }
  return node as Node
}

function childrenOf(nodes: ReadonlyMap<NodeId, Node>): Map<NodeId, NodeId[]> | undefined {
  const held = new Map<NodeId, Slot[]>()
  const roots: NodeId[] = []
  for (const node of nodes.values()) {
    const parent = parentOf(node)
    if (parent == null) {
      roots.push(node.id)
      continue
    }
    if (!nodes.has(parent.id)) return undefined
    const slot = { at: parent.at, id: node.id }
    const list = held.get(parent.id)
    if (list === undefined) held.set(parent.id, [slot])
    else list.push(slot)
  }
  const children = new Map<NodeId, NodeId[]>()
  for (const [id, list] of held)
    children.set(
      id,
      list.sort(slotOrder).map((slot) => slot.id),
    )
  let reached = 0
  while (roots.length > 0) {
    reached += 1
    const below = children.get(roots.pop()!)
    for (const id of below ?? []) roots.push(id)
  }
  return reached === nodes.size ? children : undefined
}

function readNodeRevs(raw: unknown): Map<RevisionKey, Rev> | undefined {
  const list = plain(raw)
  if (list === undefined) return undefined
  const own = new Map<RevisionKey, Rev>()
  for (const name in list) {
    if (!Object.hasOwn(list, name)) continue
    const write = readWriteKey(name)
    const read = readRev(list[name])
    if (write === undefined || read === undefined) return undefined
    own.set(write, read)
  }
  return own
}

function readRevs(raw: unknown, nodes: ReadonlyMap<NodeId, Node>): Map<NodeId, Map<RevisionKey, Rev>> | undefined {
  const found = plain(raw)
  if (found === undefined) return undefined
  const revs = new Map<NodeId, Map<RevisionKey, Rev>>()
  for (const key in found) {
    if (!Object.hasOwn(found, key)) continue
    const own = readNodeRevs(found[key])
    if (!nodes.has(key as NodeId) || own === undefined) return undefined
    revs.set(key as NodeId, own)
  }
  return revs
}

export type StoredNode = { readonly node: Node; readonly revs: ReadonlyMap<RevisionKey, Rev> }

export function readStoredNode(id: string, rawNode: unknown, rawRevs: unknown): StoredNode | undefined {
  const node = readNode(id, rawNode)
  const revs = readNodeRevs(rawRevs)
  return node === undefined || revs === undefined ? undefined : { node, revs }
}

export const revsToJson = (revs: ReadonlyMap<RevisionKey, Rev> | undefined): unknown => Object.fromEntries(revs ?? [])

export const runsToJson = (runs: ReadonlyMap<string, Run>): unknown =>
  Object.fromEntries([...runs].map(([name, run]) => [name, { ...run, guarded: [...run.guarded] }]))

function readOnces(raw: unknown): Map<string, Rev> | undefined {
  const found = plain(raw)
  if (found === undefined) return undefined
  const onces = new Map<string, Rev>()
  for (const once in found) {
    if (!Object.hasOwn(found, once)) continue
    const read = readRev(found[once])
    if (read === undefined) return undefined
    onces.set(once, read)
  }
  return onces
}

export function readRuns(raw: unknown, nodes?: ReadonlyMap<NodeId, Node>): Map<string, Run> | undefined {
  const found = plain(raw)
  if (found === undefined) return undefined
  const runs = new Map<string, Run>()
  for (const [name, each] of Object.entries(found)) {
    const run = plain(each)
    if (run === undefined || (run.phase !== "running" && run.phase !== "stopped") || !Array.isArray(run.guarded))
      return undefined
    const guarded = new Set<NodeId>()
    for (const item of run.guarded) {
      const id = readNodeId(item)
      if (id === undefined) return undefined
      if (nodes === undefined || nodes.has(id)) guarded.add(id)
    }
    const started = readRev(run.started ?? 0)
    const wrote = readRev(run.wrote ?? 0)
    const agent = run.agent ?? ""
    const named = run.name ?? ""
    const undone = run.undone ?? false
    if (typeof undone !== "boolean") return undefined
    const slide = run.slide === undefined ? undefined : readNodeId(run.slide)
    const deckAppearanceRev = readRev(run.deckAppearanceRev)
    if (run.deckAppearanceRev !== undefined && deckAppearanceRev === undefined) return undefined
    const changedSlides: NodeId[] = []
    if (run.changedSlides !== undefined) {
      if (!Array.isArray(run.changedSlides)) return undefined
      for (const raw of run.changedSlides) {
        const changed = readNodeId(raw)
        if (changed === undefined) return undefined
        changedSlides.push(changed)
      }
    }
    if (typeof agent !== "string" || typeof named !== "string" || started === undefined || wrote === undefined)
      return undefined
    if (run.slide !== undefined && slide === undefined) return undefined
    runs.set(name, {
      phase: run.phase,
      guarded,
      agent,
      name: named,
      undone,
      started,
      wrote,
      ...(slide === undefined ? {} : { slide }),
      ...(changedSlides.length === 0 ? {} : { changedSlides }),
      ...(deckAppearanceRev === undefined ? {} : { deckAppearanceRev }),
    })
  }
  return runs
}

const foldKeys = new Set(["rev", "nodes", "revs", "onces", "runs"])

export function readFold(raw: unknown): Doom | undefined {
  const found = plain(raw)
  if (found === undefined || Object.keys(found).some((key) => !foldKeys.has(key))) return undefined
  const head = readRev(found.rev)
  const stored = plain(found.nodes)
  if (head === undefined || stored === undefined) return undefined
  const nodes = new Map<NodeId, Node>()
  for (const key in stored) {
    if (!Object.hasOwn(stored, key)) continue
    const node = readNode(key, stored[key])
    if (node === undefined) return undefined
    nodes.set(node.id, node)
  }
  const children = childrenOf(nodes)
  const revs = readRevs(found.revs, nodes)
  const onces = readOnces(found.onces)
  const runs = readRuns(found.runs, nodes)
  if (children === undefined || revs === undefined || onces === undefined || runs === undefined) return undefined
  return { nodes, revs, children, rev: head, onces, runs }
}

export function readLanded(raw: unknown, doom: Doom): Landed | Refusal {
  const found = plain(raw)
  if (found === undefined) return refuse("shape")
  const { rev: at, ...rest } = found
  const landed = readRev(at)
  if (landed === undefined) return refuse("shape")
  const edit = readEdit(rest, doom)
  return isRefusal(edit) ? edit : { ...edit, rev: landed }
}
