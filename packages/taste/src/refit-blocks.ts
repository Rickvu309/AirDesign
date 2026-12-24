import * as doom from "@airdesign/doom"

import { BlockPropertyError, CallBudgetError, drawingUpTo } from "./tree/index.js"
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

function nearestFit(asked: Box, was: Box, fits: (box: Box) => boolean): Box | undefined {
  if (fits(asked) || !fits(was)) return asked
  let stopped: CallBudgetError | undefined
  const tried = (box: Box) => {
    try {
      return fits(box)
    } catch (error) {
      if (!(error instanceof CallBudgetError)) throw error
      stopped = error
      return false
    }
  }
  const h = Math.max(was.h, asked.h)
  const taller = { ...asked, y: asked.y === was.y ? asked.y : asked.y + asked.h - h, h }
  const found = taller.h > asked.h && tried(taller) ? nearest(asked, taller, tried) : nearest(asked, was, tried)
  if (found.w !== was.w || found.h !== was.h) return found
  if (stopped !== undefined) throw stopped
  return undefined
}

function fitTest(fold: doom.Doom, id: doom.NodeId, sizing: doom.Props["sizing"] | undefined) {
  const node = fold.nodes.get(id)
  const [origin, was] = [doom.propOf(node, "origin"), doom.propOf(node, "box")]
  if (origin === undefined || was === undefined) return undefined
  const byWidth = sizing?.h === "hug" && !heightOf(origin)
  const roomOf = (box: Box): Room => (byWidth ? { w: box.w } : { w: box.w, h: box.h })
  const least = byWidth ? { w: sizing?.minW ?? 0 } : { w: sizing?.minW ?? 0, h: sizing?.minH ?? 0 }
  const [deck, held] = [doom.deckOf(fold), byWidth ? undefined : sizing]
  const fits = (box: Box) =>
    box.w >= (least.w ?? 0) && box.h >= (least.h ?? 0) && faultAt(origin, deck, roomOf(box), held) === undefined
  return { was, fits }
}

const fitted = new WeakMap<doom.Doom, Map<string, Box | "asked" | undefined>>()

export function fitAt(
  fold: doom.Doom,
  id: doom.NodeId,
  asked: Box,
  sizing: doom.Props["sizing"] | undefined = doom.propOf(fold.nodes.get(id), "sizing"),
): Box | undefined {
  const key = JSON.stringify([id, asked, sizing ?? null])
  const known = fitted.get(fold) ?? new Map<string, Box | "asked" | undefined>()
  if (!known.has(key)) {
    const test = fitTest(fold, id, sizing)
    const found = test === undefined ? asked : nearestFit(asked, test.was, test.fits)
    known.set(key, found === asked ? "asked" : found)
    fitted.set(fold, known)
  }
  const found = known.get(key)
  return found === "asked" ? asked : found
}

type Size = { readonly w: number; readonly h: number }

type Draws = { left: number }

export function leastFit(
  fold: doom.Doom,
  id: doom.NodeId,
  sides: { readonly w: boolean; readonly h: boolean },
): ((asked: Size, draws?: Draws, ratio?: boolean) => Size & { readonly settled: boolean }) | undefined {
  const sizing: doom.Props["sizing"] = doom.propOf(fold.nodes.get(id), "sizing") ?? { w: "fixed", h: "fixed" }
  const held: doom.Props["sizing"] = { ...sizing, w: sides.w ? "fixed" : sizing.w, h: sides.h ? "fixed" : sizing.h }
  const test = fitTest(fold, id, held)
  if (test === undefined) return undefined
  const { was } = test
  const fitting: Size[] = []
  const failing: Size[] = []
  let roomy: boolean | undefined
  let shown: Size | undefined
  const search = (asked: Size, draws: Draws, ratio: boolean): Size & { readonly settled: boolean } => {
    let settled = true
    const fits = (w: number, h: number): boolean | undefined => {
      if (fitting.some((each) => w >= each.w && h >= each.h)) return true
      if (failing.some((each) => w <= each.w && h <= each.h)) return false
      if (draws.left <= 0) {
        settled = false
        return undefined
      }
      draws.left -= 1
      const fit = test.fits({ ...was, w, h })
      ;(fit ? fitting : failing).push({ w, h })
      return fit
    }
    const least = (asked: number, at: (v: number) => boolean | undefined, most: number, known = most) => {
      if (asked >= most) return asked
      let [low, high] = [0, Math.min(most, known)]
      while (Math.floor((low + high) / 2) > low && high > asked) {
        const mid = Math.floor((low + high) / 2)
        const fit = at(mid)
        if (fit === undefined) return high
        if (fit) high = mid
        else low = mid
      }
      return Math.max(asked, high)
    }
    roomy ??= fits(was.w, was.h)
    if (roomy === false) return { ...asked, settled }
    const start = { w: sides.w ? Math.max(asked.w, was.w) : asked.w, h: sides.h ? Math.max(asked.h, was.h) : asked.h }
    if (roomy === undefined) return { ...start, settled: false }
    if (ratio && asked.w > 0) {
      const along = (w: number) => Math.round((w * asked.h) / asked.w)
      const w = least(asked.w, (at) => fits(at, along(at)), was.w)
      return { w, h: w === asked.w ? asked.h : along(w), settled }
    }
    const tall = Math.max(was.h, asked.h)
    const knownW = Math.min(...fitting.flatMap((each) => (each.h <= tall ? [each.w] : [])))
    const w = sides.w ? least(asked.w, (at) => fits(at, tall), was.w, knownW) : asked.w
    const knownH = Math.min(...fitting.flatMap((each) => (each.w <= w ? [each.h] : [])))
    const h = sides.h ? least(asked.h, (at) => fits(w, at), Math.max(was.h, asked.h), knownH) : asked.h
    return { w, h, settled }
  }
  return (asked, draws = { left: Infinity }, ratio = false) => {
    const found = search(asked, draws, ratio)
    if (found.settled) shown = found
    if (found.settled || shown === undefined) return found
    return { w: Math.max(asked.w, shown.w), h: Math.max(asked.h, shown.h), settled: false }
  }
}

export const refitBlocks: doom.Refit = (before, writes, after) => {
  const touched = new Set(writes.map(({ node }) => node))
  const resized = [...new Set(writes.flatMap((write) => (write.prop === "box" ? [write.node] : [])))]
  const sizes: doom.Write[] = []
  const intents: Rebuild[] = []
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
      const fits = fitAt(before, id, now, sizing)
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
  return [...sizes, ...rebuilt(after, intents)]
}

type Rebuild = Extract<doom.Intent, { op: "rebuild" }>

function rebuilt(fold: doom.Doom, intents: readonly Rebuild[]): readonly doom.Write[] {
  if (intents.length === 0) return []
  const compiled = doom.intentWrites(fold, intents, {
    mint: mintAfter(fold),
    placement: placementRules,
    starts: startRules,
  })
  return doom.isRefusal(compiled) ? [] : compiled.writes
}

const looked = (fold: doom.Doom) => {
  const deck = doom.deckNode(fold)
  return deck?.theme !== undefined && deck.size !== undefined
}

export const redrawBlocks: NonNullable<doom.UndoBy["redraw"]> = (fold, roots) =>
  rebuilt(
    fold,
    (looked(fold) ? roots : []).flatMap((id): Rebuild[] => {
      const node = fold.nodes.get(id)
      const origin = doom.propOf(node, "origin")
      if (origin === undefined) return []
      try {
        const { tree } = drawingUpTo(doom.limits.elements, () => drawnAt(origin, doom.deckOf(fold), roomOfLayer(node)))
        return [{ op: "rebuild", target: id, base: tree, next: tree }]
      } catch (error) {
        if (!(error instanceof BlockPropertyError)) throw error
        return []
      }
    }),
  )
