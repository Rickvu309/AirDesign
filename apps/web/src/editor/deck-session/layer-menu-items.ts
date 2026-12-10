import * as doom from "@airdesign/doom"
import { togglable } from "./toggle-intents"

export type LayerMenuItem =
  | { readonly kind: "mask" | "unmask"; readonly layers: readonly doom.NodeId[] }
  | { readonly kind: "detach"; readonly layers: readonly doom.NodeId[] }

function coveredAbove(view: doom.Doom, id: doom.NodeId, chosen: ReadonlySet<doom.NodeId>): boolean {
  const parent = doom.parentOf(view.nodes.get(id))?.id
  if (parent === undefined) return false
  const siblings = doom.childrenOf(view, parent)
  const at = siblings.findIndex((node) => node.id === id)
  return siblings.slice(at + 1).some((node) => !chosen.has(node.id) && doom.propOf(node, "hidden") !== true)
}

export function layerMenuItems(view: doom.Doom, ids: readonly doom.NodeId[]): readonly LayerMenuItem[] {
  const layers = togglable(view, ids)
  const chosen = new Set(ids)
  const masked = layers.length > 0 && layers.every((id) => doom.propOf(view.nodes.get(id), "mask") === true)
  const maskable = layers.length > 0 && layers.every((id) => coveredAbove(view, id, chosen))
  const blocks = ids.filter((id) => doom.propOf(view.nodes.get(id), "origin") !== undefined)
  return [
    ...(masked ? [{ kind: "unmask" as const, layers }] : maskable ? [{ kind: "mask" as const, layers }] : []),
    ...(blocks.length > 0 && blocks.length === ids.length ? [{ kind: "detach" as const, layers: blocks }] : []),
  ]
}
