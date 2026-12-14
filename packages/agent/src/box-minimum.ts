import * as doom from "@airdesign/doom"
import { blockOf, fitAt, growthOf, variablesOf } from "@airdesign/taste"

import { refused, type Answer } from "./answer.js"

type Size = { readonly w?: number; readonly h?: number }
type Placed = Size & { readonly x?: number; readonly y?: number }

function grownStart(start: number, length: number, least: number, room: number | undefined): number {
  const centred = Math.round(start - (least - length) / 2)
  if (room === undefined) return centred
  const [low, high] = [Math.min(start, 0), Math.max(start + length, room)]
  return high - least < low ? centred : Math.min(Math.max(centred, low), high - least)
}

export function roomOfParent(view: doom.Doom, id: doom.NodeId | undefined): Size {
  const box = doom.propOf(view.nodes.get(id as doom.NodeId), "box")
  return box ?? doom.deckOf(view).size
}

export function grownToMinimum<B extends Placed>(
  sizing: doom.Props["sizing"] | undefined,
  box: B,
  room: Size,
): B | undefined {
  const leastOf = (given: number | undefined, least: number | undefined) =>
    given !== undefined && least !== undefined && given < least ? least : given
  const [w, h] = [leastOf(box.w, sizing?.minW), leastOf(box.h, sizing?.minH)]
  if (w === box.w && h === box.h) return undefined
  const along = (start: number | undefined, length: number | undefined, least: number | undefined, space?: number) =>
    start === undefined || length === undefined || least === undefined || least === length
      ? start
      : grownStart(start, length, least, space)
  return {
    ...box,
    ...(w === undefined ? {} : { w }),
    ...(h === undefined ? {} : { h }),
    ...(box.x === undefined ? {} : { x: along(box.x, box.w, w, room.w) }),
    ...(box.y === undefined ? {} : { y: along(box.y, box.h, h, room.h) }),
  }
}

type Sizing = doom.Props["sizing"] | undefined

export function leastSizing(sizingAt: (w?: number) => Sizing, w: number | undefined): Sizing {
  const at = sizingAt(w)
  if (at !== undefined || w === undefined) return at
  const least = sizingAt()?.minW
  return least === undefined || least <= w ? undefined : sizingAt(least)
}

export function grownNote(block: string, id: string, box: Placed): string {
  const sides = (["x", "y", "w", "h"] as const).flatMap((key) =>
    box[key] === undefined ? [] : [`${key}: ${String(box[key])}`],
  )
  return `${block} ${id} grew to box { ${sides.join(", ")} }, the least it draws in.`
}

export function grownResize(
  view: doom.Doom,
  intent: doom.Intent,
): { readonly intent: doom.Intent; readonly note: string } | undefined {
  if (intent.op !== "update" || intent.box === undefined) return undefined
  const node = view.nodes.get(intent.target as doom.NodeId)
  const [block, was] = [doom.propOf(node, "origin")?.block, doom.propOf(node, "box")]
  if (node === undefined || block === undefined || was === undefined || !growthOf(block)) return undefined
  const given = Object.fromEntries(Object.entries(intent.box).filter(([, value]) => typeof value === "number"))
  const asked = { ...was, ...given }
  const least = grownToMinimum(doom.propOf(node, "sizing"), asked, roomOfParent(view, doom.parentOf(node)?.id)) ?? asked
  const fits = fitAt(view, node.id, least)
  if (fits === undefined || (fits.w === asked.w && fits.h === asked.h)) return undefined
  return {
    intent: { ...intent, box: { ...intent.box, x: fits.x, y: fits.y, w: fits.w, h: fits.h } },
    note: grownNote(block, node.id, fits),
  }
}

const sides = [
  { side: "w", limit: "minW", word: "wide" },
  { side: "h", limit: "minH", word: "tall" },
] as const

function adviceOf(block: string, variables: doom.Variables): string {
  const advice = blockOf(block, variables)?.advice
  return advice === undefined ? "" : ` ${advice}`
}

function narrowerLayout(block: string, least: number, variables: doom.Variables): string {
  const listed = blockOf(block, variables)
  const smallest = listed !== undefined && listed.forms.length > 1 ? listed.minimum.w : undefined
  return smallest === undefined || smallest >= least
    ? ""
    : ` To go narrower, place a new ${String(block)} in a box down to ${String(smallest)} px wide, which draws its narrower layout.`
}

export function belowMinimum(
  name: string,
  sizing: doom.Props["sizing"] | undefined,
  box: Size = {},
  layout?: { readonly block: string; readonly variables: doom.Variables },
): Answer | undefined {
  for (const { side, limit, word } of sides) {
    const least = sizing?.[limit]
    const given = box[side]
    if (least !== undefined && given !== undefined && given < least)
      return refused("field", {
        field: `box.${side}`,
        note: `${name} is at least ${String(least)} px ${word}. Give box.${side} of ${String(least)} or more.${layout === undefined ? "" : adviceOf(layout.block, layout.variables)}${side === "w" && layout !== undefined ? narrowerLayout(layout.block, least, layout.variables) : ""}`,
      })
  }
  return undefined
}

export function resizedBelowMinimum(view: doom.Doom, intent: doom.Intent): Answer | undefined {
  if ((intent.op !== "update" && intent.op !== "move") || intent.box === undefined) return undefined
  const targets: readonly string[] = intent.op === "update" ? [intent.target] : intent.targets
  for (const id of new Set(targets)) {
    const node = view.nodes.get(id as doom.NodeId)
    if (node === undefined) continue
    const block = doom.propOf(node, "origin")?.block
    const name = block ?? doom.propOf(node, "name") ?? node.id
    const { theme, size, values } = doom.deckOf(view)
    const layout = block === undefined ? undefined : { block, variables: variablesOf(theme, size, values) }
    const short = belowMinimum(name, doom.propOf(node, "sizing"), intent.box, layout)
    if (short !== undefined) return short
  }
  return undefined
}

const sizeWords = (box: Size, asked: Size) =>
  box.h === asked.h
    ? `${String(box.w)} px wide`
    : box.w === asked.w
      ? `${String(box.h)} px tall`
      : `${String(box.w)} x ${String(box.h)}`

export function resizedPastFit(view: doom.Doom, intent: doom.Intent): Answer | undefined {
  if (intent.op !== "update" || intent.box === undefined) return undefined
  const given = Object.fromEntries(Object.entries(intent.box).filter(([, value]) => typeof value === "number"))
  const node = view.nodes.get(intent.target as doom.NodeId)
  const [block, box] = [doom.propOf(node, "origin")?.block, doom.propOf(node, "box")]
  if (node === undefined || block === undefined || box === undefined) return undefined
  const asked = { ...box, ...given }
  if (asked.w === box.w && asked.h === box.h) return undefined
  const fits = fitAt(view, node.id, asked)
  if (fits === asked) return undefined
  return refused("field", {
    field: "box",
    note:
      fits === undefined
        ? `${block} cannot draw its content in ${sizeWords(asked, box)}, and its content needs the box it has now. Keep box.w ${String(box.w)} and box.h ${String(box.h)}, or change its props.`
        : `${block} cannot draw its content in ${sizeWords(asked, box)}. The nearest size that fits is ${String(fits.w)} x ${String(fits.h)}: give box { w: ${String(fits.w)}, h: ${String(fits.h)} }.`,
  })
}
