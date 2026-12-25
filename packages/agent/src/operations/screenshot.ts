import { screenshotWidths, type ScreenshotArea } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { told } from "../answer.js"
import { mostAsked } from "../budget.js"
import { defineOperation, limitOf, type OperationContext } from "../operation.js"

const refuse = (at: Pick<OperationContext, "refuse">, field: string, note: string) =>
  at.refuse(told(false, { ok: false, refusal: "field", field, note: `field ${field}. ${note}` }))

const sides = ["x", "y", "w", "h"] as const

function areaOf(raw: unknown, size: { readonly w: number; readonly h: number }): ScreenshotArea | undefined {
  if (typeof raw !== "object" || raw === null || Object.keys(raw).length !== sides.length) return undefined
  const { x, y, w, h } = raw as Readonly<Record<string, unknown>>
  if (![x, y, w, h].every(Number.isFinite)) return undefined
  const area = { x, y, w, h } as ScreenshotArea
  const shows = area.x < size.w && area.y < size.h && area.x + area.w > 0 && area.y + area.h > 0
  return area.w >= 1 && area.h >= 1 && shows ? area : undefined
}

export const screenshot = defineOperation({
  name: "screenshot",
  fields: ["target", "zoom", "grid", "width", "limit"],
  example: "screenshot({ target: slide })",
  run: (at, { target, zoom = false, grid = false, width, limit }) => {
    const { size } = doom.deckOf(at.view)
    const area = typeof zoom === "boolean" ? undefined : areaOf(zoom, size)
    if (typeof zoom !== "boolean" && area === undefined)
      return refuse(
        at,
        "zoom",
        "Give true for the target layer, or { x, y, w, h } in slide pixels for an area on the slide at least 1 wide and high.",
      )
    if (typeof grid !== "boolean") return refuse(at, "grid", "Give true, or leave grid out.")
    if (target === undefined) {
      if (zoom !== false || grid)
        return refuse(at, "target", "Name a slide or layer, or leave zoom and grid out for the whole deck.")
      at.sheet()
      return
    }
    const node = at.node(target, "target")
    const slide = doom.slideOf(at.view, node.id)
    const near = area ?? (zoom === true && node.id !== slide ? node.id : undefined)
    const widest = near === undefined ? size.w : screenshotWidths.most
    const usual = Math.min(screenshotWidths.usual, widest)
    const most = Math.min(screenshotWidths.most, widest)
    const least = Math.min(screenshotWidths.least, most)
    if (width !== undefined && (!Number.isInteger(width) || (width as number) < least || (width as number) > most))
      return refuse(
        at,
        "width",
        `Give a whole number of pixels from ${String(least)} to ${String(most)}, or leave width out for ${String(usual)}.`,
      )
    const count = limitOf(at, limit, mostAsked.shotsPerCall)
    if (slide === undefined) return
    const view = { ...(near === undefined ? {} : { zoom: near }), ...(grid ? { grid } : {}) }
    at.screenshot(slide, (width as number | undefined) ?? usual, count, near === undefined && !grid ? undefined : view)
  },
})
