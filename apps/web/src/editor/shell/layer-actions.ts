import * as doom from "@airdesign/doom"
import type { SlideGeometry } from "@/editing/slide-geometry"
import { arranged, hasHeldClip, pasteHeldClip, type LayerActionOption } from "../canvas-gestures/index"
import {
  intentWrites,
  layerMenuItems,
  layerMenuText,
  noSelection,
  removeIntents,
  toggleIntents,
  type EditorClient,
  type LayerMenuItem,
  type Selection,
} from "../deck-session/index"

export type LayerActionContext = {
  readonly client: EditorClient
  readonly view: doom.Doom
  readonly geometry: SlideGeometry
  readonly measure: doom.Measure | null
  readonly selection: Selection
  readonly slide: doom.NodeId
  readonly onSelection: (next: Selection) => void
}

const searchWords: Readonly<Record<LayerMenuItem["kind"], string>> = {
  copy: "copy clipboard",
  cut: "cut clipboard",
  paste: "paste clipboard",
  duplicate: "duplicate clone",
  delete: "delete remove",
  front: "bring to front order top arrange",
  forward: "bring forward order up arrange",
  backward: "send backward order down arrange",
  back: "send to back order bottom arrange",
  group: "group combine",
  ungroup: "ungroup split",
  frame: "frame wrap container",
  "flip-horizontal": "flip horizontal mirror",
  "flip-vertical": "flip vertical mirror",
  mask: "use as mask clip",
  unmask: "remove mask unmask unclip",
  detach: "detach block unlink",
  lock: "lock freeze",
  unlock: "unlock unfreeze",
  hide: "hide invisible",
  show: "show unhide visible",
}

export function runLayerMenuItem(item: LayerMenuItem, context: LayerActionContext): void {
  if (item.disabled === true) return
  const targeted = { ...context, selection: { ...context.selection, ids: item.layers } }
  switch (item.kind) {
    case "detach":
      context.client.push(item.layers.map((node) => ({ node, prop: "origin", value: null })))
      return
    case "mask":
    case "unmask": {
      const made = intentWrites(context.view, toggleIntents(context.view, item.layers, "mask"))
      if (made !== null) context.client.push(made.writes)
      return
    }
    case "paste":
      pasteHeldClip(targeted)
      return
    case "delete": {
      const intents = removeIntents(context.view, item.layers)
      const made = intents.length === 0 ? null : intentWrites(context.view, intents, { measure: context.measure })
      if (made !== null) context.client.push(made.writes)
      context.onSelection(noSelection)
      return
    }
    case "lock":
    case "unlock":
      arranged("lock", targeted)
      return
    case "hide":
    case "show":
      arranged("hide", targeted)
      return
    default:
      arranged(item.kind, targeted)
  }
}

export function layerActionOptions(context: LayerActionContext): readonly LayerActionOption[] {
  return layerMenuItems(context.view, context.selection.ids, { canPaste: hasHeldClip() })
    .filter((item) => item.disabled !== true)
    .map((item) => {
      const entry = layerMenuText[item.kind]
      return {
        key: `layer-${item.kind}`,
        label: entry.label,
        shortcut: entry.shortcut,
        words: searchWords[item.kind],
        run: () => runLayerMenuItem(item, context),
      }
    })
}
