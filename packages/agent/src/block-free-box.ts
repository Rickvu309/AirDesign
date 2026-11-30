import * as doom from "@airdesign/doom"
import { blocks, placementRules, variablesOf } from "@airdesign/taste"

import { refused, type Answer } from "./answer.js"

type Area = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Box = { readonly x: number; readonly y: number; readonly w?: number; readonly h?: number }
type Placed = { readonly box: Box; readonly free?: number }

function bodyRegion(view: doom.Doom, parent: doom.NodeId): Area | undefined {
  if (view.nodes.get(parent)?.type !== "slide") return undefined
  const { theme, size } = doom.deckOf(view)
  const v = variablesOf(theme, size)
  const at = (name: string) => Number(v[`layout.${name}`])
  return { x: at("margin.side"), y: at("region.body.y"), w: at("region.body.w"), h: at("region.body.h") }
}

function within(area: Area, region: Area | undefined): Area {
  if (region === undefined) return area
  const x = Math.max(area.x, region.x)
  const y = Math.max(area.y, region.y)
  const w = Math.min(area.x + area.w, region.x + region.w) - x
  const h = Math.min(area.y + area.h, region.y + region.h) - y
  return { x, y, w: Math.max(0, w), h: Math.max(0, h) }
}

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
  const { box, sizing } = drawn.props as Partial<doom.Props>
  const listed = blocks().find((each) => each.name === name)
  if (listed?.fills === "slide") return wholeSlide(view, parent, name)
  const least = listed?.minimum ?? { w: 0 }
  const free = doom.contentAreaOf(view, parent, placementRules)
  const area = free === undefined ? undefined : within(free, bodyRegion(view, parent))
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
