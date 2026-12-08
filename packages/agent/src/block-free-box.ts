import * as doom from "@airdesign/doom"
import { blockOf, placementRules, variablesOf } from "@airdesign/taste"

import { refused, type Answer } from "./answer.js"

type Box = { readonly x: number; readonly y: number; readonly w?: number; readonly h?: number }
type Placed = { readonly box: Box; readonly free?: number }

function wholeSlide(view: doom.Doom, parent: doom.NodeId, name: string): Placed | Answer {
  const empty = view.nodes.get(parent)?.type === "slide" && doom.childrenOf(view, parent).length === 0
  return empty
    ? { box: { x: 0, y: 0 } }
    : refused("field", {
        field: "box",
        note: `${name} fills the whole slide. Place it on an empty slide, or give it a box.`,
      })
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
  const area = doom.contentAreaOf(view, parent, placementRules)
  if (area === undefined || area.w < least.w || area.h < (least.h ?? 0))
    return refused("field", {
      field: "box",
      note: `${name} needs a free area at least ${String(least.w)} px wide${least.h === undefined ? "" : ` and ${String(least.h)} px tall`}, and this slide has ${area === undefined ? "none" : `${String(area.w)} by ${String(area.h)} px`}. Make room or give a box.`,
    })
  const wide = (box?.w ?? 0) > area.w
  const grows = sizing?.h === "hug"
  const tall = !grows && (box?.h ?? 0) > area.h
  return {
    box: { x: area.x, y: area.y, ...(wide ? { w: area.w } : {}), ...(tall ? { h: area.h } : {}) },
    ...(grows ? { free: area.h } : {}),
  }
}
