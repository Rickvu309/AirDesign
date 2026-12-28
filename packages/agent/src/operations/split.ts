import { readStoredPicture, type StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { refused, told } from "../answer.js"
import { defineOperation, type OperationContext, roots } from "../operation.js"
import { pictureAt } from "../film-photos.js"
import { photoLayer, shownImage } from "../photo-layer.js"
import { type SplitLayer, withGroups } from "../split-groups.js"
import { outOf } from "../split-check.js"
import type { Split } from "../split-layers.js"
import { likenessOf } from "../split-like.js"
import { screenSwap } from "../screen-swap.js"
import { photoRefusal } from "../split-needs.js"
import { pieceOf, placedAt, shownOf } from "../split-piece.js"
import { splitAnswer, swapAnswer } from "../split-words.js"

const [mostLines, longestLine, mostLetters] = [400, 500, 8_000]
const mostLayers = 2_000

type Target = { readonly layer: doom.Node; readonly parent: doom.Node; readonly asset: StoredPicture }

function targetOf(at: OperationContext, target: unknown): Target {
  const node = at.node(target, "target")
  const wrong = (note: string) => at.refuse(refused("field", { field: "target", node: node.id, note }))
  const layer = photoLayer(at.view, node)
  const asset = layer === undefined ? undefined : readStoredPicture(shownImage(layer)?.asset)
  if (layer === undefined || asset === undefined)
    return wrong("split takes a picture layer that shows a screenshot. Insert the screenshot with kind picture first.")
  const parent = at.view.nodes.get(doom.parentOf(layer)?.id as doom.NodeId)
  if (layer.type === "slide" || parent === undefined || doom.propOf(layer, "box") === undefined)
    return wrong("This screenshot is the slide's own background. Insert it as a picture layer, then split that.")
  if (doom.isLaidOut(parent))
    return wrong("This picture sits in an automatic row, column or grid. Move it out first, then split it.")
  return { layer, parent, asset }
}

function linesOf(at: OperationContext, words: unknown): readonly string[] {
  if (words === undefined) return []
  const given: readonly unknown[] = Array.isArray(words) ? words : [words]
  const lines = given.flatMap((each) => (typeof each === "string" ? each.split("\n") : [undefined]))
  const wrong = lines.some((line) => line === undefined || line.length > longestLine) || lines.length > mostLines
  const letters = lines.reduce((sum, line) => sum + (line ?? "").length, 0)
  if (wrong || letters > mostLetters)
    return at.refuse(
      refused("field", {
        field: "words",
        note: `Give words as a list of the lines you read on the screenshot, at most ${String(mostLines)} lines and ${String(mostLetters)} letters, as in ["Orders today", "New order"].`,
      }),
    )
  return lines.map((line) => line!.trim()).filter((line) => line !== "")
}

function likeOf(at: OperationContext, like: unknown, layer: doom.Node): doom.Node {
  const node = at.node(like, "like")
  if (node.id !== layer.id && node.type === "frame" && doom.childrenOf(at.view, node.id).length > 0) return node
  return at.refuse(
    refused("field", {
      field: "like",
      node: node.id,
      note: "like takes the frame that an earlier split made from another screenshot of the same page. Split that one first and give its id.",
    }),
  )
}

function checkFit(at: OperationContext, { layers, width }: Pick<Split, "layers" | "width">, wide: number) {
  const refuse = (note: string) => at.refuse(refused("field", { field: "target", note }))
  if (layers.length > mostLayers)
    refuse(
      `This screenshot has ${String(layers.length)} parts, more than one slide can hold well. Crop the picture to the part you will move, then split that.`,
    )
  const smallest = Math.min(...layers.flatMap((layer) => (layer.kind === "words" ? [layer.size] : [])))
  const least = Math.ceil((width * doom.textLimits.size.min) / smallest)
  if (wide < least)
    refuse(
      `This picture is too small here for its words to become text. Make it at least ${String(least)} wide, split it, then set it back to the size you want.`,
    )
}

const sizeOf = ({ width, height }: { readonly width?: number; readonly height?: number }) =>
  width === undefined || height === undefined ? undefined : { width, height }

async function swapped(at: OperationContext, target: unknown, image: unknown, lines: readonly string[], like: unknown) {
  const wrong = (field: string, note: string) => at.refuse(refused("field", { field, note }))
  const { id } = at.node(target, "target")
  const { photo } = at
  if (like !== undefined) return wrong("like", "Give image alone: the parts keep their names and their moves.")
  if (photo === undefined) return wrong("target", "This server does not split screenshots.")
  if (typeof image !== "string") return wrong("image", "Give the new screenshot, as fill.image takes it.")
  const found = await pictureAt(at, image)
  const swap = await screenSwap({
    view: at.view,
    target: id,
    asset: found.asset,
    words: lines,
    split: photo.split,
    size: async (asset, layer) => (layer === undefined ? sizeOf(found) : (await at.pictures([layer])).get(asset)),
  })
  if (!swap.ok) return at.refuse(told(false, { ...swap, field: swap.refusal === "unsplit" ? "target" : "image" }))
  const before = at.view
  const added = await at.step(swap.intent)
  const doubted = added.flatMap((each) => {
    const reads = swap.doubted.get(doom.propOf(at.view.nodes.get(each), "name") ?? "")
    return reads === undefined ? [] : [{ id: each, reads }]
  })
  return swapAnswer({ ...swap, unsure: [...swap.unsure, ...doubted], out: outOf(before, at.view, swap) })
}

export const split = defineOperation({
  name: "split",
  fields: ["target", "words", "like", "image"],
  writes: true,
  guide: "photo",
  example: `split({ target: insert({ parent: slide, kind: "picture", name: "Orders", fill: { image: "brand:stripe.com" }, box: { x: 200, y: 100, w: 1200, h: 800 } }), words: ["Orders today", "New order"] })`,
  run: async (at, { target, words, like, image }) => {
    if (image !== undefined) return swapped(at, target, image, linesOf(at, words), like)
    const { layer, parent, asset } = targetOf(at, target)
    const lines = linesOf(at, words)
    const other = like === undefined ? undefined : likeOf(at, like, layer)
    if (at.photo === undefined)
      return at.refuse(refused("field", { field: "target", note: "This server does not split screenshots." }))
    const box = doom.propOf(layer, "box")!
    const size = (await at.pictures([layer])).get(asset) ?? { width: box.w, height: box.h }
    const shown = shownOf(layer, box, size)
    const answered = await at.photo.split(asset, {
      words: lines,
      ...(shown.crop === undefined ? {} : { crop: shown.crop }),
    })
    if (!answered.ok) return at.refuse(told(false, { ...answered, field: "target" }))
    const angled = photoRefusal(answered)
    if (angled !== undefined) return at.refuse(refused("field", { field: "target", note: angled }))
    checkFit(at, answered, shown.at.w)
    const grouped = withGroups(answered.layers)
    const found = { ...answered, layers: grouped.length > mostLayers ? answered.layers : grouped }
    const likeness = other && likenessOf(at.view, other, pieceOf(found, layer, box, shown.at), found)
    const named = ({ id, name }: SplitLayer) => likeness?.names.get(id) ?? name
    const made = { ...found, layers: found.layers.map((part) => ({ ...part, name: named(part) })) }
    if (made.layers.length < 2)
      return at.refuse(
        refused("field", {
          field: "target",
          note: "No words, buttons or cards were found in this picture, so it stays as it is. split is for screenshots of apps and web pages.",
        }),
      )
    const group = pieceOf(made, layer, box, shown.at)
    const [, only, ...others] = group.children ?? []
    const straight = box.rotation === 0 && !box.flipH && !box.flipV
    const alone = made.clear && straight && only !== undefined && others.length === 0 ? only : undefined
    const piece = alone === undefined ? group : placedAt(alone, layer, box)
    const id = await at.allOrNothing(async () => {
      const [added] = roots(at, await at.step({ op: "paste", parent: parent.id, piece }))
      await at.edit({ op: "move", targets: [added], before: layer.id })
      await at.edit({ op: "remove", targets: [layer.id] })
      return added!
    })
    at.named(piece.name, [id])
    if (alone === undefined) return splitAnswer(at.view, id, made, likeness)
    const isText = doom.propOf(at.view.nodes.get(id)!, "text") !== undefined
    return isText
      ? { id }
      : { id, note: "These words do not match the picture in any font here, so it stays a picture." }
  },
})
