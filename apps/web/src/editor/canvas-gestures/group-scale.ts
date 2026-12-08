import * as doom from "@airdesign/doom"
import { propOf } from "@airdesign/doom"
import { isGroup } from "@/design/layer-kind"
import type { SlideGeometry } from "@/editing/slide-geometry"
import { heldBox, turned, type Hold, type Limits } from "./transform-math"

export type Scaling = Omit<Hold, "limits">

export const limitsOf = (view: doom.Doom, id: doom.NodeId): Limits => propOf(view.nodes.get(id), "sizing") ?? {}

function scaledEnd(end: doom.End, across: number, down: number): doom.End {
  return "node" in end ? end : { x: Math.round(end.x * across), y: Math.round(end.y * down) }
}

export function scaledChildren(
  view: doom.Doom,
  geometry: SlideGeometry,
  id: doom.NodeId,
  across: number,
  down: number,
  scaling: Scaling,
): readonly doom.Write[] {
  return (view.children.get(id) ?? []).flatMap((child): doom.Write[] => {
    const node = view.nodes.get(child)
    const placed = geometry.byId.get(child)
    if (node === undefined || placed === undefined) return []
    const line = propOf(node, "geometry")
    if (line?.kind === "line")
      return [
        {
          node: child,
          prop: "geometry",
          value: { ...line, start: scaledEnd(line.start, across, down), end: scaledEnd(line.end, across, down) },
        },
      ]
    const stored = propOf(node, "box") ?? doom.unfittedBox(placed.node.box)
    const sideways = Math.abs(stored.rotation % 180) === 90
    const widthScale = sideways ? down : across
    const heightScale = sideways ? across : down
    const center = { x: (stored.x + stored.w / 2) * across, y: (stored.y + stored.h / 2) * down }
    const own = limitsOf(view, child)
    const limits = { ...own, minW: own.minW ?? 1, minH: own.minH ?? 1 }
    const box = {
      ...stored,
      ...heldBox(stored, stored.rotation, center, { x: widthScale, y: heightScale }, { ...scaling, limits }),
    }
    return [
      { node: child, prop: "box", value: box },
      ...(isGroup(view, child)
        ? scaledChildren(view, geometry, child, widthScale, heightScale, {
            ...scaling,
            anchor: turned(scaling.anchor, -stored.rotation),
          })
        : []),
    ]
  })
}
