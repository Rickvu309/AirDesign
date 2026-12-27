import * as doom from "@airdesign/doom"
import { togglable } from "./toggle-intents"

export type LayerMenuGroup = "clipboard" | "order" | "structure" | "transform" | "mask" | "state"

export type LayerMenuKind =
  | "copy"
  | "cut"
  | "paste"
  | "duplicate"
  | "delete"
  | "front"
  | "forward"
  | "backward"
  | "back"
  | "group"
  | "ungroup"
  | "frame"
  | "flip-horizontal"
  | "flip-vertical"
  | "mask"
  | "unmask"
  | "detach"
  | "lock"
  | "unlock"
  | "hide"
  | "show"

export type LayerMenuItem = {
  readonly kind: LayerMenuKind
  readonly group: LayerMenuGroup
  readonly layers: readonly doom.NodeId[]
  readonly disabled?: boolean
}

export type LayerMenuOptions = {
  readonly canPaste?: boolean
}

function coveredAbove(view: doom.Doom, id: doom.NodeId, chosen: ReadonlySet<doom.NodeId>): boolean {
  const parent = doom.parentOf(view.nodes.get(id))?.id
  if (parent === undefined) return false
  const siblings = doom.childrenOf(view, parent)
  const at = siblings.findIndex((node) => node.id === id)
  return siblings.slice(at + 1).some((node) => !chosen.has(node.id) && doom.propOf(node, "hidden") !== true)
}

function activeMaskOf(view: doom.Doom, id: doom.NodeId): doom.NodeId | null {
  let current: doom.NodeId | undefined = id
  while (current !== undefined) {
    const node = view.nodes.get(current)
    if (node === undefined || !doom.isLive(node)) return null
    if (doom.propOf(node, "mask") === true) return current
    const parent = doom.parentOf(node)?.id
    if (parent === undefined) return null
    const siblings = doom.childrenOf(view, parent)
    const at = siblings.findIndex((sibling) => sibling.id === current)
    for (let index = at - 1; index >= 0; index -= 1) {
      const sibling = siblings[index]
      if (
        sibling !== undefined &&
        doom.isLive(sibling) &&
        doom.propOf(sibling, "hidden") !== true &&
        doom.propOf(sibling, "mask") === true
      )
        return sibling.id
    }
    if (view.nodes.get(parent)?.type === "slide") return null
    current = parent
  }
  return null
}

function activeMasksFor(view: doom.Doom, ids: readonly doom.NodeId[]): readonly doom.NodeId[] {
  const found: doom.NodeId[] = []
  const seen = new Set<doom.NodeId>()
  for (const id of ids) {
    const mask = activeMaskOf(view, id)
    if (mask === null || seen.has(mask)) continue
    seen.add(mask)
    found.push(mask)
  }
  return found
}

const orders = ["front", "forward", "backward", "back"] as const

export function layerMenuItems(
  view: doom.Doom,
  ids: readonly doom.NodeId[],
  options: LayerMenuOptions = {},
): readonly LayerMenuItem[] {
  const layers = togglable(view, ids)
  if (layers.length === 0) return []
  const chosen = new Set(layers)
  const unmaskLayers = activeMasksFor(view, layers)
  const maskable = layers.every((id) => coveredAbove(view, id, chosen))
  const blocks = layers.filter((id) => doom.propOf(view.nodes.get(id), "origin") !== undefined)
  const hasFrame = layers.some((id) => view.nodes.get(id)?.type === "frame")
  const allLocked = layers.every((id) => doom.propOf(view.nodes.get(id), "locked") === true)
  const allHidden = layers.every((id) => doom.propOf(view.nodes.get(id), "hidden") === true)
  return [
    { kind: "copy", group: "clipboard", layers },
    { kind: "cut", group: "clipboard", layers },
    { kind: "paste", group: "clipboard", layers, disabled: options.canPaste !== true },
    { kind: "duplicate", group: "clipboard", layers },
    { kind: "delete", group: "clipboard", layers },
    ...orders.map((kind): LayerMenuItem => ({
      kind,
      group: "order",
      layers,
      disabled: doom.reorderWrites(view, layers, kind).length === 0,
    })),
    { kind: "group", group: "structure", layers },
    ...(hasFrame ? [{ kind: "ungroup" as const, group: "structure" as const, layers }] : []),
    { kind: "frame", group: "structure", layers },
    { kind: "flip-horizontal", group: "transform", layers },
    { kind: "flip-vertical", group: "transform", layers },
    ...(unmaskLayers.length > 0
      ? [{ kind: "unmask" as const, group: "mask" as const, layers: unmaskLayers }]
      : maskable
        ? [{ kind: "mask" as const, group: "mask" as const, layers }]
        : []),
    ...(blocks.length > 0 && blocks.length === layers.length
      ? [{ kind: "detach" as const, group: "mask" as const, layers: blocks }]
      : []),
    { kind: allLocked ? "unlock" : "lock", group: "state", layers },
    { kind: allHidden ? "show" : "hide", group: "state", layers },
  ]
}
