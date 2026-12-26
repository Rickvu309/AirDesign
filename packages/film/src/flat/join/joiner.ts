import { invertMatrix, multiplyMatrix, type Resolved, roundedRectPath } from "@airdesign/doom"
import { clamp } from "../../pose/numbers.js"
import { type Brush, type Layer, lay, setMatrix, sheets, type Tools } from "../brush.js"
import { feelAt } from "../feel.js"
import { around, cornersIn, grown, type Matrix, sightMatrix } from "../geometry.js"
import { meaner, type Moment, stepsFor } from "../mean.js"
import { moverOf } from "../motion.js"
import type { painterOf } from "../painter.js"
import type { FlatShot, Track } from "../shot.js"
import { sighterOf } from "../sight.js"
import { foundAt, pathTo, standOf } from "../stood.js"
import { type Join, type Joined, joinedAt, type Laid } from "./join.js"

type Painter = ReturnType<typeof painterOf>
type Room = { readonly width: number; readonly height: number }
type Shots = { readonly before: FlatShot; readonly after: FlatShot & { readonly join: NonNullable<FlatShot["join"]> } }

function cardOf(shot: FlatShot, id: string | undefined, beat: number) {
  const path = id === undefined ? null : pathTo(shot.layers, id)
  if (path === null) return undefined
  const mover = moverOf(shot)
  const found = foundAt(path, mover, beat)
  const view = sightMatrix(sighterOf(shot, mover)(found.top, beat), shot.size.w, shot.size.h)
  const { w, h } = found.node.box
  const area = around(cornersIn(multiplyMatrix(view, found.matrix), { x: 0, y: 0, w, h }))
  return area.w >= 1 && area.h >= 1 ? { area, radius: standOf(found, view).radius } : undefined
}

function joinOf({ before, after }: Shots): Join {
  const { how, layer, side = "right", beats } = after.join
  const half = beats / 2
  if (how === "fade") return { how }
  if (how === "push") return { how, side }
  const card = how === "back" ? cardOf(after, layer, half) : cardOf(before, layer, before.beats - half)
  if (how === "wipe") return card === undefined ? { how, side } : { how, side, card }
  return card === undefined ? { how: "fade" } : { how, card }
}

const only = (path: readonly Resolved[]): Resolved => {
  const [first, ...others] = path
  return others.length === 0 ? first! : { ...first!, clip: false, children: [only(others)] }
}

const apartFrom = (nodes: readonly Resolved[], id: string): Resolved[] =>
  nodes.flatMap((node) => (node.id === id ? [] : [{ ...node, children: apartFrom(node.children, id) }]))

const edge = 1e-6

type Drawing = { readonly sheet: Layer; readonly at: Matrix }

export function joinerOf(shots: Shots, paint: (shot: FlatShot) => Painter, tools: Tools) {
  const { before, after } = shots
  const { beats, ease, layer } = after.join
  const { path } = tools
  const { size } = after
  const join = joinOf(shots)
  const pool = sheets(tools)
  const mean = meaner(pool)
  const lifted = join.how === "wipe" && join.card !== undefined ? pathTo(before.layers, layer!) : null
  const bodiless = (lifted ?? []).slice(0, -1).map(({ id }) => {
    const tracks: readonly Track[] = [...(before.motion[id] ?? []), { keys: [{ at: 0, body: 0 }] }]
    return [id, tracks] as const
  })
  const painters = {
    before: paint(lifted === null ? before : { ...before, layers: apartFrom(before.layers, lifted.at(-1)!.id) }),
    after: paint(after),
    carried:
      lifted === null
        ? null
        : paint({
            ...before,
            layers: [only(lifted)],
            motion: { ...before.motion, ...Object.fromEntries(bodiless) },
          }),
  }

  return function draw(brush: Brush, room: Room, { open, close, most }: Moment): number {
    const { width, height } = room
    const unit = width / size.w
    const seen = ([a, b, c, d, x, y]: Matrix): Matrix => [a, b, c, d, x * unit, y * unit]
    const at = (beat: number) => joinedAt(join, size, clamp(feelAt(ease, beat / beats + 0.5), edge, 1 - edge))
    const middle = at((open + close) / 2)
    const frame = { x: 0, y: 0, w: width, h: height }

    const spots = ({ laid, carried }: Joined) => [
      ...[...laid.map(({ matrix }) => matrix), ...(carried === undefined ? [] : [carried])].flatMap((matrix) =>
        cornersIn(seen(matrix), frame),
      ),
      ...laid.flatMap(({ clip }) => (clip === undefined ? [] : cornersIn([unit, 0, 0, unit, 0, 0], clip.area))),
    ]
    const [from, to] = [spots(at(open)), spots(at(close))]
    const travel = Math.max(...from.map(({ x, y }, one) => Math.hypot(to[one]!.x - x, to[one]!.y - y)))
    const steps = stepsFor(travel, most)
    const margin = steps === 1 ? 0 : Math.ceil(Math.min(travel, width / 2))
    const region = grown(frame, margin)

    const drawn = (painter: Painter, matrix: Matrix, offset: number, bare = false): Drawing => {
      const sheet = pool.take(region)
      const outer = seen(matrix)
      painter.draw(sheet.brush, room, { open: open + offset, close: close + offset, most }, { outer, region, bare })
      return { sheet, at: invertMatrix(outer) }
    }
    const matrixOf = (shot: Laid["shot"]) => middle.laid.find((each) => each.shot === shot)!.matrix
    const pictures = {
      before: drawn(painters.before, matrixOf("before"), before.beats),
      after: drawn(painters.after, matrixOf("after"), 0),
    }
    const near =
      middle.carried === undefined || painters.carried === null
        ? null
        : drawn(painters.carried, middle.carried, before.beats, true)

    const place = (onto: Layer, { sheet, at: back }: Drawing, matrix: Matrix) => {
      setMatrix(onto.brush, multiplyMatrix(seen(matrix), back), onto.region)
      onto.brush.drawImage(sheet.sheet, 0, 0, region.w, region.h, region.x, region.y, region.w, region.h)
    }
    const compose = (onto: Layer, beat: number) => {
      const { laid, carried } = at(beat)
      for (const [level, { shot, matrix, opacity, clip }] of laid.entries()) {
        onto.brush.save()
        if (clip !== undefined) {
          const { area, radius } = clip
          setMatrix(onto.brush, [unit, 0, 0, unit, area.x * unit, area.y * unit], onto.region)
          onto.brush.clip(path(roundedRectPath(area.w, area.h, [radius, radius, radius, radius])))
        }
        if (level === 1) {
          setMatrix(onto.brush, seen(matrix), onto.region)
          onto.brush.clip(path(roundedRectPath(width, height, [0, 0, 0, 0])))
        }
        onto.brush.globalAlpha = opacity
        place(onto, pictures[shot], matrix)
        onto.brush.restore()
      }
      if (near === null || carried === undefined) return
      onto.brush.save()
      place(onto, near, carried)
      onto.brush.restore()
    }

    const onto: Layer = { brush, sheet: brush.canvas, region: frame }
    if (steps === 1) compose(onto, (open + close) / 2)
    else {
      const total = mean(frame, steps, { open, close, most }, compose)
      lay(onto, total)
      pool.give(total)
    }
    for (const each of [pictures.before, pictures.after, near]) if (each !== null) pool.give(each.sheet)
    return steps
  }
}
