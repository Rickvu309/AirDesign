import * as doom from "@airdesign/doom"

export const writeNodesSql = `
insert into deck.doom_node (deck, id, type, parent, node, revs)
select landed.id, incoming.id, incoming.type, incoming.parent, incoming.node, incoming.revs
from landed, jsonb_to_recordset($NODES::jsonb) as incoming(id text, type text, parent text, node jsonb, revs jsonb)
on conflict (deck, id) do update
  set type = excluded.type, parent = excluded.parent, node = excluded.node, revs = excluded.revs`

export function nodeRows(fold: doom.Doom, ids: Iterable<doom.NodeId>) {
  const rows: { id: string; type: string; parent: string | null; node: doom.Node; revs: unknown }[] = []
  for (const id of ids) {
    const node = fold.nodes.get(id)
    if (node !== undefined)
      rows.push({
        id,
        type: node.type,
        parent: doom.parentOf(node)?.id ?? null,
        node,
        revs: doom.revsToJson(fold.revs.get(id)),
      })
  }
  return rows
}
