import { type Box, insideMargins, largestFreeBox } from "./box-placement.js"
import { type Draft, Stop, draftOf, stop } from "./intent-draft.js"
import type { NodeId } from "../model/index.js"
import type { Px } from "../model/index.js"
import type { LayoutBox } from "../model/index.js"
import type { Doom, Node } from "../model/index.js"
import { boxOf, childrenOf, deckNode, descendantsOf, isLaidOut, propOf } from "../model/index.js"
import { measureWith } from "../layout/index.js"
import type { Defaults, PlacementRules } from "./placement-rules.js"
import { solveLayout } from "../layout/index.js"
import type { Theme } from "../model/index.js"

export type Area = { readonly x: Px; readonly y: Px; readonly w: Px; readonly h: Px }
export type Region = "margins" | "body"

const estimate = measureWith({})

export function themeOf(draft: Draft): Theme {
  const deck = deckNode(draft.doom)
  return (deck === undefined ? undefined : propOf(deck, "theme")) ?? stop("missing")
}

export function slideSize(draft: Draft): { readonly w: Px; readonly h: Px } {
  const deck = deckNode(draft.doom)
  return (deck === undefined ? undefined : propOf(deck, "size")) ?? stop("missing")
}

export const defaultsOf = (draft: Draft): Defaults =>
  draft.placement.defaults(themeOf(draft), slideSize(draft), propOf(deckNode(draft.doom), "values"))

export function sizeOf(draft: Draft, parent: Node): { readonly w: Px; readonly h: Px } {
  if (parent.type === "slide") return slideSize(draft)
  const box = boxOf(parent, draft.reading.boxes)
  return { w: box.w, h: box.h }
}

function heldBy(child: Node, laid: ReadonlyMap<NodeId, LayoutBox>): LayoutBox {
  const drawn = boxOf(child, laid)
  if (propOf(child, "role") !== "title") return drawn
  const room = boxOf(child)
  const top = Math.min(drawn.y, room.y)
  return { ...room, y: top, h: Math.max(drawn.y + drawn.h, room.y + room.h) - top }
}

function usableOf(draft: Draft, parent: Node, region: Region): Box {
  const { w, h } = sizeOf(draft, parent)
  if (parent.type !== "slide") return insideMargins({ width: w, height: h }, draft.placement)
  const { margin, body } = defaultsOf(draft)
  const edge = Math.round(h * draft.placement.edgeShare)
  const across = { x: margin, cx: w - 2 * margin }
  return region === "margins" ? { ...across, y: edge, cy: h - 2 * edge } : { ...across, y: body.y, cy: body.h }
}

function freeArea(draft: Draft, parent: Node, region: Region): Area | undefined {
  const { w, h } = sizeOf(draft, parent)
  if (w <= 0 || h <= 0) return undefined
  if (isLaidOut(parent)) return { x: 0, y: 0, w, h }
  const rules = draft.placement
  const usable = usableOf(draft, parent, region)
  const clear = defaultsOf(draft).gap
  const children = childrenOf(draft.doom, parent.id).filter((child) => propOf(child, "hidden") !== true)
  const laid = draft.reading.boxes ?? solveLayout(draft.doom, parent.id, draft.reading.measure ?? estimate)
  const free = (underTitles: boolean): Area | undefined => {
    const taken = children
      .map((child) => {
        const box = heldBy(child, laid)
        return underTitles && propOf(child, "role") === "title" ? { ...box, y: 0, h: box.y + box.h } : box
      })
      .map((box) => {
        const x = Math.floor(box.x - clear)
        const y = Math.floor(box.y - clear)
        return { x, y, cx: Math.ceil(box.x + box.w + clear) - x, cy: Math.ceil(box.y + box.h + clear) - y }
      })
    const best = largestFreeBox({ width: w, height: h }, usable, taken, rules)
    if (best === undefined || best.cx < w * rules.smallestFreeShare.w || best.cy < h * rules.smallestFreeShare.h)
      return undefined
    return { x: best.x, y: best.y, w: best.cx, h: best.cy }
  }
  return free(true) ?? free(false)
}

export function alignedWithTitle(draft: Draft, slide: Node, area: Area): Area {
  const title = descendantsOf(draft.doom, slide.id).find((node) => propOf(node, "role") === "title")
  const box = title === undefined ? undefined : boxOf(title, draft.reading.boxes)
  if (box === undefined) return area
  const left = Math.max(area.x, box.x)
  const right = Math.min(area.x + area.w, box.x + box.w)
  return right > left && box.x >= area.x ? { ...area, x: left, w: right - left } : area
}

export function areaFor(draft: Draft, parent: Node, box: Area | undefined, region: Region = "body"): Area {
  if (box !== undefined) return box
  const free = freeArea(draft, parent, region) ?? stop("limit", parent.id, "box")
  return parent.type === "slide" ? alignedWithTitle(draft, parent, free) : free
}

export function contentAreaOf(
  doom: Doom,
  parent: NodeId,
  rules: PlacementRules,
  region: Region = "body",
): Area | undefined {
  const node = doom.nodes.get(parent)
  if (node === undefined) return undefined
  const draft = draftOf(doom, () => parent, rules)
  try {
    return areaFor(draft, node, undefined, region)
  } catch (thrown) {
    if (thrown instanceof Stop) return undefined
    throw thrown
  }
}
