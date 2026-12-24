import * as doom from "@airdesign/doom"
import { fieldOf } from "./look-followed.js"
import { cell, isShown, shown, type Miss } from "./rules.js"

type Bindings = Readonly<Record<string, string>>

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
