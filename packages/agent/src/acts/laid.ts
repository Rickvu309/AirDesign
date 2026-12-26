import * as doom from "@airdesign/doom"

import { motionOf } from "../film-moves.js"
import type { OperationContext } from "../operation.js"
import { type Laid, middle, type Place, type Point } from "./act.js"
import { type Ordered, orderedAt, spanOf } from "./when.js"

type Pose = NonNullable<doom.Move["to"]>
type Stands = {
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly rotate: number
  readonly opacity: number
  readonly scroll: number
  readonly lift: number
  readonly w: number
  readonly h: number
  readonly pivot: readonly [number, number]
  readonly pin: readonly [number, number]
}
type Name = Exclude<keyof Stands, "pivot" | "pin">

const names = ["x", "y", "scale", "rotate", "opacity", "scroll", "lift", "w", "h"] as const satisfies readonly Name[]
const whole = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1, scroll: 0, lift: 0 }
const centre = [0.5, 0.5] as const
const half = 0.5
const quarter = 0.25

const partsIn = (words: string, by: doom.Move["by"]) =>
  by === "letter" ? words.replace(/\s/gu, "").length : words.split(by === "line" ? /\n/u : /\s+/u).length

const by = (x: number, y: number): doom.Matrix => [1, 0, 0, 1, x, y]
const inOrder = (...matrices: readonly doom.Matrix[]) => matrices.reduce(doom.multiplyMatrix, doom.identityMatrix)

function turned(degrees: number, scale: number): doom.Matrix {
  const [sin, cos] = [Math.sin((degrees * Math.PI) / 180) * scale, Math.cos((degrees * Math.PI) / 180) * scale]
  return [cos, sin, -sin, cos, 0, 0]
}

function around(matrix: doom.Matrix, { w, h }: { readonly w: number; readonly h: number }): Place {
  const corners = [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: 0, y: h },
    { x: w, y: h },
  ].map((corner) => doom.applyMatrix(matrix, corner))
  const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)]
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

const holds = ({ x, y, w, h }: Place, point: Point) =>
  point.x >= x && point.x <= x + w && point.y >= y && point.y <= y + h

function covered(one: Place, over: Place): number {
  const across = Math.min(one.x + one.w, over.x + over.w) - Math.max(one.x, over.x)
  const down = Math.min(one.y + one.h, over.y + over.h) - Math.max(one.y, over.y)
  return (Math.max(0, across) * Math.max(0, down)) / Math.max(1, one.w * one.h)
}

export type Shot = {
  readonly startOf: (layer: doom.NodeId, move: doom.Move) => number
  readonly ordered: (layer: doom.NodeId, beat: number) => readonly Ordered[]
  readonly at: (beat: number) => Laid
}

export async function shotOf(at: OperationContext, shot: doom.NodeId): Promise<Shot> {
  const { view } = at
  const { boxes } = await at.laid([shot])
  const moves = (layer: doom.NodeId) => motionOf(view, layer)
  const kids = (layer: doom.NodeId) => doom.childrenOf(view, layer).map(({ id }) => id)
  const text = (layer: doom.NodeId) => doom.propOf(view.nodes.get(layer), "text")?.chars ?? ""
  const parentOf = (layer: doom.NodeId) => {
    const above = doom.parentOf(view.nodes.get(layer))?.id
    return above === shot ? undefined : above
  }
  const pathOf = (layer: doom.NodeId): readonly doom.NodeId[] => {
    const above = parentOf(layer)
    return above === undefined ? [layer] : [...pathOf(above), layer]
  }
  const reads = {
    motionOf: moves,
    known: new Map(),
    parts: (layer: doom.NodeId, move: doom.Move) =>
      move.by === "child" ? kids(layer).length : partsIn(move.part?.words ?? text(layer), move.by),
  }
  const ordered = (layer: doom.NodeId, beat: number) => orderedAt(reads, layer, beat)
  const box = (layer: doom.NodeId): doom.Box => {
    const own = doom.propOf(view.nodes.get(layer), "box")
    const empty = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false }
    return { ...empty, ...own, ...boxes?.get(layer) }
  }
  const paintsOf = (layer: doom.NodeId) => doom.propOf(view.nodes.get(layer), "fills") ?? []
  const hollow = (layer: doom.NodeId) => {
    const node = view.nodes.get(layer)
    const drawn = doom.propOf(node, "strokes")?.length ?? 0
    const empty = paintsOf(layer).length === 0 && kids(layer).length === 0 && text(layer) === ""
    return empty && (drawn > 0 || doom.propOf(node, "fills") !== undefined)
  }
  const heldBy = (layer: doom.NodeId, name: "pivot" | "pin") =>
    moves(layer).moves.findLast((move) => move[name] !== undefined)?.[name]
  const known = new Map<string, Stands>()

  function standsAt(layer: doom.NodeId, now: number): Stands {
    const key = `${layer} ${String(now)}`
    const found = known.get(key)
    if (found !== undefined) return found
    const { w, h } = box(layer)
    known.set(key, { ...whole, w, h, pivot: centre, pin: centre })
    const stands = posedAt(layer, now)
    known.set(key, stands)
    return stands
  }

  function posedAt(layer: doom.NodeId, now: number): Stands {
    const { w, h } = box(layer)
    const rest = { ...whole, w, h }
    const stands: Partial<Record<Name, number>> = {}
    const played = ordered(layer, now).filter(({ move }) => move.back !== true && (move.by ?? move.part) === undefined)
    const take = (pose: Pose, end: number) => {
      for (const name of names) if (pose[name] !== undefined) stands[name] = pose[name]
      const meets = pose.on ?? pose.as
      if (meets === undefined || !view.nodes.has(meets)) return
      const there = placeAt(meets, end)
      const goal = toward(layer, middle(there), end)
      stands.x = goal.x + (pose.x ?? 0)
      stands.y = goal.y + (pose.y ?? 0)
      if (pose.as !== undefined) Object.assign(stands, { w: there.w, h: there.h })
    }
    for (const { move, end, begun } of played) {
      const { from, to, steps } = move
      if (!begun) {
        for (const name of names) if (from?.[name] !== undefined) stands[name] ??= from[name]
        continue
      }
      const met = (from?.on ?? from?.as) === undefined ? [] : (["x", "y", "w", "h"] as const)
      for (const name of [...names.filter((each) => from?.[each] !== undefined), ...met]) stands[name] = rest[name]
      if (to !== undefined) take(to, end)
      for (const step of steps ?? []) take(step, end)
    }
    return { ...rest, ...stands, pivot: heldBy(layer, "pivot") ?? centre, pin: heldBy(layer, "pin") ?? centre }
  }

  function insideOf(layer: doom.NodeId | undefined, now: number): doom.Matrix {
    if (layer === undefined) return doom.identityMatrix
    const { w, h } = box(layer)
    const stands = standsAt(layer, now)
    const [left, top] = [(stands.w - w) * stands.pin[0], (stands.h - h) * stands.pin[1]]
    return doom.multiplyMatrix(matrixOf(layer, stands, now), by(left, top - stands.scroll))
  }

  function matrixOf(layer: doom.NodeId, { x, y, w, h, scale, rotate, pivot }: Stands, now: number) {
    const own = box(layer)
    const [left, top] = [own.x - (w - own.w) * pivot[0], own.y - (h - own.h) * pivot[1]]
    const [across, down] = [pivot[0] * w, pivot[1] * h]
    return inOrder(
      insideOf(parentOf(layer), now),
      by(x + left + w / 2, y + top + h / 2),
      turned(own.rotation, 1),
      by(across - w / 2, down - h / 2),
      turned(rotate, scale),
      by(-across, -down),
    )
  }

  function placeAt(layer: doom.NodeId, now: number): Place {
    const stands = standsAt(layer, now)
    return around(matrixOf(layer, stands, now), stands)
  }

  function toward(layer: doom.NodeId, point: Point, now: number): Point {
    const back = doom.invertMatrix(insideOf(parentOf(layer), now))
    const own = box(layer)
    const { x, y } = doom.applyMatrix(back, point)
    return { x: x - own.x - own.w / 2, y: y - own.y - own.h / 2 }
  }

  function solid(layer: doom.NodeId, now: number): boolean {
    const node = view.nodes.get(layer)
    const seen = (doom.propOf(node, "opacity") ?? 1) * standsAt(layer, now).opacity
    if (doom.propOf(node, "hidden") === true || text(layer) !== "") return false
    return paintsOf(layer).some(({ opacity = 1, visible = true }) => visible && opacity * seen >= half)
  }

  function hides(target: doom.NodeId, there: Place, passes: readonly doom.NodeId[], now: number) {
    const path = pathOf(target)
    const holder = parentOf(target)
    const over = (layer: doom.NodeId, among: readonly doom.NodeId[]) =>
      among
        .slice(among.indexOf(layer) + 1)
        .find((each) => !passes.includes(each) && solid(each, now) && covered(there, placeAt(each, now)) >= quarter)
    const beside = over(target, kids(holder ?? shot))
    if (beside !== undefined) return { by: beside, beside: true }
    if (holder === undefined || holds(placeAt(holder, now), middle(there))) return
    for (const [depth, layer] of path.slice(0, -1).entries()) {
      const cuts = doom.propOf(view.nodes.get(layer), "clip") === true && !holds(placeAt(layer, now), middle(there))
      const by = cuts ? layer : over(layer, kids(path[depth - 1] ?? shot))
      if (by !== undefined) return { by, beside: false }
    }
    return
  }

  return {
    ordered,
    startOf: (layer, move) => spanOf(reads, layer, move).start,
    at: function laidAt(beat): Laid {
      return {
        size: doom.deckOf(view).size,
        later: (beats) => laidAt(beat + beats),
        since: (layer) => {
          const fades = ordered(layer, beat).filter(({ move, begun }) => begun && move.to?.opacity !== undefined)
          return beat - (fades.at(-1)?.start ?? 0)
        },
        rest: box,
        own: (layer) => standsAt(layer, beat),
        place: (layer) => placeAt(layer, beat),
        toward: (layer, point) => toward(layer, point, beat),
        goes: (layer, { x, y }) => {
          const { x: left, y: top, w, h } = box(layer)
          return doom.applyMatrix(insideOf(parentOf(layer), beat), { x: left + w / 2 + x, y: top + h / 2 + y })
        },
        kids,
        beside: (layer) => kids(parentOf(layer) ?? shot).filter((id) => id !== layer),
        framed: (layer) => parentOf(layer) !== undefined,
        within: (layer, holder) => pathOf(layer).includes(holder),
        pivot: (layer) => heldBy(layer, "pivot"),
        hollow,
        hides: (target, there, passes) => hides(target, there, passes, beat),
        text,
      }
    },
  }
}
