import type { StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { TraceCrop } from "./deck-host.js"
import { painted, shownImage } from "./photo-layer.js"
import { layersIn, shapeLook, type Split } from "./split-layers.js"

const nearlyAll = 0.002
const screenshotName = "Original screenshot"
const pageName = "Page"

export function shownParts(view: doom.Doom, frame: doom.NodeId) {
  const held = doom.childrenOf(view, frame)
  const original = held.find(
    (node) =>
      doom.propOf(node, "hidden") === true &&
      doom.propOf(node, "name") === screenshotName &&
      shownImage(node) !== undefined,
  )
  const [first, ...rest] = held.filter((node) => node !== original)
  const isPage =
    first !== undefined &&
    doom.propOf(first, "name") === pageName &&
    doom.propOf(first, "text") === undefined &&
    doom.childrenOf(view, first.id).length === 0
  const parts = first === undefined || isPage ? rest : [first, ...rest]
  return { parts, ...(original === undefined ? {} : { original }), ...(isPage ? { page: first } : {}) }
}

export const screenshotFills = (asset: StoredPicture): doom.Props["fills"] => [{ kind: "image", asset, fit: "fill" }]

const screenshotUnder = (fills: doom.Props["fills"], box: doom.Props["box"]): doom.TreeNode => ({
  type: "shape",
  name: screenshotName,
  props: { box, geometry: { kind: "rect" }, fills, hidden: true, locked: true },
})

export type Shown = { readonly crop?: TraceCrop; readonly at: TraceCrop; readonly all: TraceCrop }

export function shownOf(layer: doom.Node, box: doom.Props["box"], size: doom.Natural): Shown {
  const all = painted(shownImage(layer)!, box, size)
  const [x, y] = [Math.max(0, all.x), Math.max(0, all.y)]
  const seen = { x, y, w: Math.min(box.w, all.x + all.w) - x, h: Math.min(box.h, all.y + all.h) - y }
  const crop = { x: (x - all.x) / all.w, y: (y - all.y) / all.h, w: seen.w / all.w, h: seen.h / all.h }
  return { at: seen, all, ...(crop.w > 1 - nearlyAll && crop.h > 1 - nearlyAll ? {} : { crop }) }
}

const always = [
  "hidden",
  "locked",
  "mask",
  "opacity",
  "effects",
  "sizing",
  "cell",
  "absolute",
  "link",
  "motion",
] as const
const kept = [...always, "radius", "strokes", "stroke"] as const

const heldBy = (layer: doom.Node, props: readonly (typeof kept)[number][]) =>
  Object.fromEntries(
    props.flatMap((prop) => {
      const value = doom.propOf(layer, prop)
      return value === undefined ? [] : [[prop, value]]
    }),
  )

export function pieceOf(split: Split, layer: doom.Node, box: doom.Props["box"], shown: TraceCrop): doom.TreeNode {
  const scale = shown.w / split.width
  const page = split.layers.find((each) => each.parent < 0)!
  const inside = layersIn(split, { x: -shown.x / scale, y: -shown.y / scale, scale }, page.id)
  const name = doom.propOf(layer, "name") ?? "Screenshot"
  const filled = shown.x + shown.y < 1 && shown.w > box.w - 1 && shown.h > box.h - 1
  const look = split.clear || page.kind !== "shape" ? {} : { fills: shapeLook(page, scale).fills! }
  const under: doom.TreeNode = {
    type: "shape",
    name: pageName,
    props: { box: { ...shown, rotation: 0, flipH: false, flipV: false }, geometry: { kind: "rect" }, ...look },
  }
  const original = screenshotUnder(doom.propOf(layer, "fills")!, {
    ...box,
    x: 0,
    y: 0,
    rotation: 0,
    flipH: false,
    flipV: false,
  })
  return {
    type: "frame",
    name,
    props: { ...heldBy(layer, kept), box, clip: !split.clear, ...(filled ? look : {}) },
    children: [original, ...(filled || split.clear ? inside : [under, ...inside])],
  }
}

export function placedAt(piece: doom.TreeNode, layer: doom.Node, { x, y }: doom.Props["box"]): doom.TreeNode {
  const props = piece.props as Partial<doom.Props>
  const box = props.box!
  return { ...piece, props: { ...props, ...heldBy(layer, always), box: { ...box, x: box.x + x, y: box.y + y } } }
}
