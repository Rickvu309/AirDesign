import * as doom from "@airdesign/doom"
import { block, blockOf, BlockPropertyError, placementRules, roomOfLayer, variablesOf } from "@airdesign/taste"

import { refused, type Answer } from "./answer.js"

type Box = { readonly x: number; readonly y: number; readonly w?: number; readonly h?: number }
type Placed = { readonly box: Box; readonly free?: number; readonly top?: boolean }

function wholeSlide(view: doom.Doom, parent: doom.NodeId, name: string): Placed | Answer {
  const empty = view.nodes.get(parent)?.type === "slide" && doom.childrenOf(view, parent).length === 0
  return empty
    ? { box: { x: 0, y: 0 } }
    : refused("field", {
        field: "box",
        note: `${name} fills the whole slide. Place it on an empty slide, or give it a box.`,
      })
}

function clearOfSource(view: doom.Doom, parent: doom.NodeId, area: ReturnType<typeof doom.contentAreaOf>) {
  if (area === undefined || view.nodes.get(parent)?.type !== "slide") return area
  const { theme, size, values } = doom.deckOf(view)
  const variables = variablesOf(theme, size, values)
  const floor = doom.numberVariable(variables, "layout.region.source.y") - doom.numberVariable(variables, "gap.group")
  return area.y + area.h <= floor ? area : { ...area, h: Math.max(0, floor - area.y) }
}

export function blockFreeBox(
  view: doom.Doom,
  parent: doom.NodeId,
  name: string,
  drawn: doom.TreeNode,
): Placed | Answer {
  const { box, sizing, origin } = drawn.props as Partial<doom.Props>
  const { theme, size, values } = doom.deckOf(view)
  const listed = blockOf(name, variablesOf(theme, size, values), theme)
  if (origin?.form === "poster" && box !== undefined) {
    const placed = wholeSlide(view, parent, name)
    if (!("box" in placed)) return placed
    return { box: { x: (size.w - box.w) / 2, y: (size.h - box.h) / 2 } }
  }
  if (listed?.fills === "slide") return wholeSlide(view, parent, name)
  const least = listed?.forms.length === 1 ? { w: sizing?.minW ?? 0, h: sizing?.minH } : (listed?.minimum ?? { w: 0 })
  const area = clearOfSource(view, parent, doom.contentAreaOf(view, parent, placementRules, listed?.fills))
  if (area === undefined || area.w < least.w || area.h < (least.h ?? 0))
    return refused("field", {
      field: "box",
      note: `${name} needs a free area at least ${String(least.w)} px wide${least.h === undefined ? "" : ` and ${String(least.h)} px tall`}, and this slide has ${area === undefined ? "none" : `${String(area.w)} by ${String(area.h)} px`}. Make room or give a box.`,
    })
  const wide = (box?.w ?? 0) > area.w
  const above = underTitle(view, parent, { x: area.x, y: area.y, w: area.w })
  return {
    box: { x: area.x, y: area.y, ...(wide ? { w: area.w } : {}), h: area.h },
    ...(sizing?.h === "hug" ? { free: area.h } : {}),
    ...(above ? { top: true } : {}),
  }
}

function freeBelow(view: doom.Doom, parent: doom.NodeId, spot: Required<Omit<Box, "h">>): number | undefined {
  if (view.nodes.get(parent)?.type !== "slide") return undefined
  const { theme, size, values } = doom.deckOf(view)
  const variables = variablesOf(theme, size, values)
  const tall = doom.numberVariable(variables, "layout.region.body.h")
  const end = doom.numberVariable(variables, "layout.region.body.y") + tall
  const gap = doom.numberVariable(variables, "gap.group")
  const below = doom.childrenOf(view, parent).flatMap((node) => {
    const box = doom.propOf(node, "box")
    if (box === undefined || box.y <= spot.y) return []
    return box.x < spot.x + spot.w && spot.x < box.x + box.w ? [box.y - gap] : []
  })
  const reach = Math.min(Math.min(end, ...below) - spot.y, tall)
  return reach > 0 ? reach : undefined
}

function underTitle(view: doom.Doom, parent: doom.NodeId, spot: Required<Omit<Box, "h">>): boolean {
  return doom.childrenOf(view, parent).some((node) => {
    const held = doom.propOf(node, "box")
    if (held === undefined || doom.propOf(node, "text")?.style !== "title") return false
    return held.y + held.h <= spot.y + 1 && held.x < spot.x + spot.w && spot.x < held.x + held.w
  })
}

function anchoredHeight(view: doom.Doom, origin: doom.Props["origin"], w: number, reach: number) {
  try {
    const drawn = block(origin.block, origin.props, { ...doom.deckOf(view), room: { w, h: reach }, top: true })
    const shaped = drawn.props as Partial<doom.Props>
    return shaped.sizing?.h === "fixed" && shaped.box !== undefined && shaped.box.h < reach ? shaped.box.h : reach
  } catch (error) {
    if (error instanceof doom.TreeRefused || error instanceof BlockPropertyError) return undefined
    throw error
  }
}

export function redrawRoom(view: doom.Doom, node: doom.Node) {
  const box = doom.propOf(node, "box")
  const origin = doom.propOf(node, "origin")
  const parent = doom.parentOf(node)?.id
  const kept = { room: roomOfLayer(node), top: false }
  if (box === undefined || origin === undefined || parent === undefined) return kept
  if (doom.propOf(node, "hand")?.["box.h"] === true) return kept
  if (view.nodes.get(parent)?.type !== "slide" || !underTitle(view, parent, box)) return kept
  const reach = freeBelow(view, parent, box)
  if (reach === undefined) return kept
  const anchored = anchoredHeight(view, origin, box.w, reach)
  return anchored === undefined || Math.abs(anchored - box.h) > 1 ? kept : { room: { w: box.w, h: reach }, top: true }
}
