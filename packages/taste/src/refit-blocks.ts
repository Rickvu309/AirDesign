import * as doom from "@airdesign/doom"

import { BlockPropertyError } from "./tree/index.js"
import { definitionNamed, drawnAt, faultAt, roomOfLayer } from "./catalog/index.js"
import { placementRules } from "./placement-rules.js"
import { startRules } from "./start-rules.js"

const minted = "fit"

const mintAfter = (fold: doom.Doom) => {
  let last = Math.max(
    0,
    ...[...fold.nodes.keys()].flatMap((id) =>
      id.startsWith(`${minted}:`) ? [Number(id.slice(minted.length + 1))] : [],
    ),
  )
  return () => doom.nodeId(`${minted}:${String((last += 1))}`)
}

type Box = doom.Props["box"]
type Room = { readonly w?: number; readonly h?: number }

const heightOf = (origin: doom.Props["origin"]) => definitionNamed(origin.block)?.fitHeight === true

function nearest(asked: Box, target: Box, fits: (box: Box) => boolean): Box {
  const steps = Math.max(Math.abs(target.w - asked.w), Math.abs(target.h - asked.h))
  const toward = (key: "x" | "y" | "w" | "h", step: number) =>
    Math.round(asked[key] + ((target[key] - asked[key]) * step) / steps)
  const at = (step: number): Box => ({
    ...asked,
    x: toward("x", step),
    y: toward("y", step),
    w: toward("w", step),
    h: toward("h", step),
  })
  let [low, high] = [0, steps]
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2)
    if (fits(at(mid))) high = mid
    else low = mid
  }
  return at(high)
}

function nearestFit(
  origin: doom.Props["origin"],
  deck: doom.DeckLook,
  asked: Box,
  was: Box,
  roomOf: (box: Box) => Room,
  least: Room,
  held: doom.Props["sizing"] | undefined,
): Box | undefined {
  const fits = (box: Box) =>
    box.w >= (least.w ?? 0) && box.h >= (least.h ?? 0) && faultAt(origin, deck, roomOf(box), held) === undefined
  if (fits(asked) || !fits(was)) return asked
  const h = Math.max(was.h, asked.h)
  const taller = { ...asked, y: asked.y === was.y ? asked.y : asked.y + asked.h - h, h }
  const found = taller.h > asked.h && fits(taller) ? nearest(asked, taller, fits) : nearest(asked, was, fits)
  return found.w === was.w && found.h === was.h ? undefined : found
}

export function fittedBox(
  fold: doom.Doom,
  id: doom.NodeId,
  asked: Box,
  sizing: doom.Props["sizing"] | undefined = doom.propOf(fold.nodes.get(id), "sizing"),
): Box | undefined {
  const node = fold.nodes.get(id)
  const [origin, was] = [doom.propOf(node, "origin"), doom.propOf(node, "box")]
  if (origin === undefined || was === undefined) return asked
  const byWidth = sizing?.h === "hug" && !heightOf(origin)
  const roomOf = (box: Box): Room => (byWidth ? { w: box.w } : { w: box.w, h: box.h })
  const least = byWidth ? { w: sizing?.minW ?? 0 } : { w: sizing?.minW ?? 0, h: sizing?.minH ?? 0 }
  return nearestFit(origin, doom.deckOf(fold), asked, was, roomOf, least, byWidth ? undefined : sizing)
}

export const refitBlocks: doom.Refit = (before, writes, after) => {
  const touched = new Set(writes.map(({ node }) => node))
  const resized = [...new Set(writes.flatMap((write) => (write.prop === "box" ? [write.node] : [])))]
  const sizes: doom.Write[] = []
  const intents: Extract<doom.Intent, { op: "rebuild" }>[] = []
  for (const id of resized) {
    const node = after.nodes.get(id)
    const origin = doom.propOf(node, "origin")
    const [was, now] = [doom.propOf(before.nodes.get(id), "box"), doom.propOf(node, "box")]
    if (origin === undefined || was === undefined || now === undefined || !doom.onDeck(after.nodes, id)) continue
    if (was.w === now.w && was.h === now.h) continue
    if (writes.some((write) => write.node === id && write.prop === "origin")) continue
    if (doom.descendantsOf(after, id).some((each) => touched.has(each.id))) continue
    const sized = heightOf(origin)
    const tall = was.h !== now.h
    const sizing = doom.propOf(node, "sizing")
    const roomOf = (box: Box): Room => (sized || tall || sizing?.h !== "hug" ? { w: box.w, h: box.h } : { w: box.w })
    try {
      const fits = fittedBox(before, id, now, sizing)
      if (fits === undefined)
        return { refused: "shape", node: id, prop: "box", field: "box", expect: { code: "content-room" } }
      if (fits !== now) sizes.push({ node: id, prop: "box", value: fits })
      const base = drawnAt(origin, doom.deckOf(before), sized ? was : roomOfLayer(before.nodes.get(id)))
      const next = drawnAt(origin, doom.deckOf(after), roomOf(fits))
      if (!doom.sameValue(base.tree, next.tree))
        intents.push({ op: "rebuild", target: id, base: base.tree, next: next.tree })
    } catch (error) {
      if (!(error instanceof BlockPropertyError)) throw error
    }
  }
  if (intents.length === 0) return sizes
  const compiled = doom.intentWrites(after, intents, {
    mint: mintAfter(after),
    placement: placementRules,
    starts: startRules,
  })
  return doom.isRefusal(compiled) ? sizes : [...sizes, ...compiled.writes]
}
