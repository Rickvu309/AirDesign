import type { StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { TraceCrop } from "./deck-host.js"
import { painted, shownImage } from "./photo-layer.js"
import { hex, layersIn, shapeLook, type Split } from "./split-layers.js"

const nearlyAll = 0.002
const screenshotName = "Original screenshot"
const pageName = "Page"
const secretsName = "Kept hidden"
const coveredName = "Screenshot under the message"
const secretsSize = 12

export function shownParts(view: doom.Doom, frame: doom.NodeId) {
  const held = doom.childrenOf(view, frame)
  const [original, covered] = [screenshotName, coveredName].map((name) =>
    held.find(
      (node) =>
        doom.propOf(node, "hidden") === true && doom.propOf(node, "name") === name && shownImage(node) !== undefined,
    ),
  )
  const secrets = held.find(
    (node) =>
      doom.propOf(node, "hidden") === true &&
      doom.propOf(node, "name") === secretsName &&
      doom.propOf(node, "text") !== undefined,
  )
  const [first, ...rest] = held.filter((node) => node !== original && node !== secrets && node !== covered)
  const isPage =
    first !== undefined &&
    doom.propOf(first, "name") === pageName &&
    doom.propOf(first, "text") === undefined &&
    doom.childrenOf(view, first.id).length === 0
  const parts = first === undefined || isPage ? rest : [first, ...rest]
  return {
    parts,
    ...(original === undefined ? {} : { original }),
    ...(secrets === undefined ? {} : { secrets }),
    ...(covered === undefined ? {} : { covered }),
    ...(isPage ? { page: first } : {}),
  }
}

export function secretsText(lines: readonly string[]): doom.Props["text"] {
  const chars = lines.join("\n")
  return {
    chars,
    spans: [{ end: chars.length, ...doom.storedFace("Inter", 400), size: secretsSize, color: hex([0, 0, 0]) }],
    paras: lines.map(() => ({ lineHeight: 1 })),
    style: "body",
    resize: "height",
    alignV: "top",
    wrap: "none",
  }
}

export const secretsUnder = (lines: readonly string[], wide: number): doom.TreeNode => ({
  type: "shape",
  name: secretsName,
  props: {
    box: { x: 0, y: 0, w: wide, h: secretsSize * lines.length, rotation: 0, flipH: false, flipV: false },
    geometry: { kind: "rect" },
    text: secretsText(lines),
    hidden: true,
    locked: true,
  },
})

export const screenshotFills = (asset: StoredPicture): doom.Props["fills"] => [{ kind: "image", asset, fit: "fill" }]

const screenshotUnder = (fills: doom.Props["fills"], box: doom.Props["box"]): doom.TreeNode => ({
  type: "shape",
  name: screenshotName,
  props: { box, geometry: { kind: "rect" }, fills, hidden: true, locked: true },
})

export const coveredUnder = (original: doom.Node): doom.TreeNode => ({
  ...screenshotUnder(doom.propOf(original, "fills")!, doom.propOf(original, "box")!),
  name: coveredName,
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

type Added = Extract<doom.Intent, { readonly op: "redraw" }>["added"][number]

export function laidUnder(added: Added[], { parent, after }: Omit<Added, "pieces">, piece: doom.TreeNode): void {
  const beside = added.findIndex((each) => each.parent === parent && each.after === after)
  if (beside < 0) added.push({ parent, after, pieces: [piece] })
  else added[beside] = { ...added[beside]!, pieces: [piece, ...added[beside]!.pieces] }
}
