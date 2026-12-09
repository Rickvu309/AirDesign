import { type Bound, type Doom, type Landed, type NodeId, type Rev, type WriteKey } from "../model/index.js"
import { fieldValue, propOf, restyles as restyling, sameValue, withValueAt } from "../model/index.js"

const restyles = (doom: Doom, { node, prop }: Landed["writes"][number]): boolean =>
  doom.nodes.get(node)?.type === "deck" && restyling(prop)

const propOfField = (field: string): string => field.split(".")[0]!

export function boundBack(
  now: Bound | undefined,
  back: Bound | null | undefined,
  restores: (prop: string) => boolean,
): Bound | null {
  const fields = [...new Set([...Object.keys(back ?? {}), ...Object.keys(now ?? {})])]
  const kept = fields.flatMap((field) => {
    const name = (restores(propOfField(field)) ? back : now)?.[field]
    return name === undefined ? [] : [[field, name] as const]
  })
  return kept.length === 0 ? null : Object.fromEntries(kept)
}

export function runBoundBack(
  now: Doom,
  node: NodeId,
  edits: readonly Pick<Landed, "writes" | "rev">[],
  back: Bound | null,
  mine: ReadonlySet<Rev>,
): Bound | null | undefined {
  const written = edits.flatMap((edit) => edit.writes.filter((write) => write.node === node))
  const named = (written.findLast((write) => write.prop === "bound")?.value ?? null) as Bound | null
  const fields = [...new Set([...Object.keys(back ?? {}), ...Object.keys(named ?? {})])]
  const changed = new Set([
    ...written.flatMap((write) => (write.prop === "bound" ? [] : [write.prop as string])),
    ...fields.filter((field) => back?.[field] !== named?.[field]).map(propOfField),
  ])
  const since = edits[0]?.rev ?? now.rev
  const restores = (prop: string) => {
    const at = now.revs.get(node)?.get(prop as WriteKey)
    return changed.has(prop) && (at === undefined || at <= since || mine.has(at))
  }
  const held = propOf(now.nodes.get(node), "bound")
  const value = boundBack(held, back, restores)
  return sameValue(value ?? {}, held ?? {}) ? undefined : value
}

export function followingLook(now: Doom, node: NodeId, prop: string, value: unknown, after: Bound | null | undefined) {
  const layer = now.nodes.get(node)
  const held = propOf(layer, "bound")
  let next = value
  for (const [field, name] of Object.entries(after === undefined ? (held ?? {}) : (after ?? {}))) {
    if (propOfField(field) !== prop || held?.[field] !== name) continue
    const shown = fieldValue(layer, field)
    if (shown !== undefined && fieldValue({ [prop]: next }, field) !== undefined)
      next = withValueAt(next, field.split(".").slice(1), shown)
  }
  return next
}

export function boundInFold(before: Doom, after: Doom, landed: Landed): ReadonlyMap<NodeId, Bound | null> {
  const settled = new Map<NodeId, Bound | null>()
  const unbinds = !landed.writes.some((write) => restyles(before, write))
  const byNode = new Map<NodeId, Landed["writes"][number][]>()
  for (const write of landed.writes) {
    const held = byNode.get(write.node)
    if (held === undefined) byNode.set(write.node, [write])
    else held.push(write)
  }
  for (const [id, writes] of byNode) {
    const was = before.nodes.get(id)
    const now = after.nodes.get(id)
    if (was === undefined || now === undefined) continue
    const binding = writes.findLast((write) => write.prop === "bound")
    const read = before.revs.get(id)?.get("bound")
    if (binding?.base !== undefined && (read === undefined || binding.base >= read)) continue
    const held = propOf(was, "bound")
    if (held === undefined && binding === undefined) continue
    const wrote = new Set<string>(writes.flatMap((write) => (write.prop === "bound" ? [] : [write.prop])))
    if (binding !== undefined && binding.base === undefined && wrote.size === 0) continue
    const asked = binding === undefined ? undefined : ((binding.value ?? {}) as Bound)
    const fields = [...new Set([...Object.keys(asked ?? {}), ...Object.keys(held ?? {})])]
    const kept = fields.flatMap((field) => {
      const name = !wrote.has(propOfField(field))
        ? held?.[field]
        : asked !== undefined && Object.hasOwn(asked, field)
          ? asked[field]
          : unbinds && !sameValue(fieldValue(was, field), fieldValue(now, field))
            ? undefined
            : held?.[field]
      return name === undefined ? [] : [[field, name] as const]
    })
    const next = kept.length === 0 ? null : Object.fromEntries(kept)
    if (!sameValue(next ?? {}, propOf(now, "bound") ?? {})) settled.set(id, next)
  }
  return settled
}
