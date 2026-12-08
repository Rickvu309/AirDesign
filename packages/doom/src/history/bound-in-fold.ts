import { type Bound, type Doom, type Landed, type NodeId, fieldValue, propOf, sameValue } from "../model/index.js"

const restyles = (doom: Doom, { node, prop }: Landed["writes"][number]): boolean =>
  doom.nodes.get(node)?.type === "deck" && (prop === "size" || prop.startsWith("theme"))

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

export function boundInFold(before: Doom, after: Doom, landed: Landed): ReadonlyMap<NodeId, Bound | null> {
  const settled = new Map<NodeId, Bound | null>()
  const unbinds = !landed.writes.some((write) => restyles(before, write))
  for (const id of new Set(landed.writes.map((write) => write.node))) {
    const was = before.nodes.get(id)
    const now = after.nodes.get(id)
    if (was === undefined || now === undefined) continue
    const binding = landed.writes.findLast((write) => write.node === id && write.prop === "bound")
    const read = before.revs.get(id)?.get("bound")
    if (binding?.base !== undefined && (read === undefined || binding.base >= read)) continue
    const held = propOf(was, "bound")
    if (held === undefined && binding === undefined) continue
    const wrote = new Set<string>(
      landed.writes.flatMap((write) => (write.node === id && write.prop !== "bound" ? [write.prop] : [])),
    )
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
