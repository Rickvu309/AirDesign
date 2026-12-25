import { readStoredPicture, type StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { figureAbove } from "@/editing/figure-turn"
import { personAbove } from "../deck-session/index"

export type PhotoOn = {
  readonly node: doom.NodeId
  readonly asset: StoredPicture
  readonly at: number
  readonly paint: doom.ImagePaint & doom.Paint
}

export function imageOn(view: doom.Doom, node: doom.NodeId): PhotoOn | undefined {
  const held = view.nodes.get(node)
  const fills = doom.isLive(held) ? (doom.propOf(held, "fills") ?? []) : []
  const at = fills.findLastIndex((paint) => paint.kind === "image" && paint.visible !== false)
  const paint = fills[at]
  const asset = paint?.kind === "image" ? readStoredPicture(paint.asset) : undefined
  return paint?.kind === "image" && asset !== undefined ? { node, asset, at, paint } : undefined
}

const plainShapes = new Set(["icon", "line"])

export function photoOn(view: doom.Doom, ids: readonly doom.NodeId[]): PhotoOn | undefined {
  const [node] = ids
  if (node === undefined || ids.length !== 1) return undefined
  const found = imageOn(view, node)
  const geometry = doom.propOf(view.nodes.get(node), "geometry")
  if (found === undefined || found.paint.recolor !== undefined) return undefined
  if (geometry !== undefined && plainShapes.has(geometry.kind)) return undefined
  if (doom.lockedIn(view, node) || figureAbove(view, node) !== undefined || personAbove(view, node) !== undefined)
    return undefined
  return found
}

export const deckPhotos = (view: doom.Doom): readonly PhotoOn[] => {
  const shown = [...view.nodes.keys()].flatMap((node) => photoOn(view, [node as doom.NodeId]) ?? [])
  return [...new Map(shown.map((photo) => [photo.asset, photo])).values()]
}
