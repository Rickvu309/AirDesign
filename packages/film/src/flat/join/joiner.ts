import { identityMatrix, invertMatrix, multiplyMatrix, type Resolved, roundedRectPath } from "@airdesign/doom"
import { clamp, smooth } from "../../pose/numbers.js"
import { type Brush, type Layer, lay, setMatrix, sheets, type Tools } from "../brush.js"
import { overhang } from "../covers.js"
import { shadowReach } from "../effects.js"
import { onceThere } from "../feel.js"
import { around, by, cornersIn, grown, type Matrix, sightMatrix } from "../geometry.js"
import { meaner, type Moment, stepsFor } from "../mean.js"
import { moverOf } from "../motion.js"
import type { painterOf } from "../painter.js"
import type { FlatShot, Track } from "../shot.js"
import { loosened } from "../riding.js"
import { sighterOf } from "../sight.js"
import { foundAt, pathTo, standOf } from "../stood.js"
import type { Cut, Placed } from "../under.js"
import { type Card, type Join, type Joined, joinedAt, type Laid, windsUp } from "./join.js"

type Painter = ReturnType<typeof painterOf>
type Room = { readonly width: number; readonly height: number }
type Shots = { readonly before: FlatShot; readonly after: FlatShot & { readonly join: NonNullable<FlatShot["join"]> } }

function cardIn(shot: FlatShot, id: string | undefined): (beat: number) => Card | undefined {
  const path = id === undefined ? null : pathTo(shot.layers, id)
  if (path === null) return () => undefined
  const mover = moverOf(shot)
  const sightOf = sighterOf(shot, mover)
  const outAt = loosened(shot)
  return (beat) => {
    const found = foundAt(path, mover, beat)
    const view = sightMatrix(sightOf(found.top, beat), shot.size.w, shot.size.h)
    const { box, geometry } = found.node
    const area = around(cornersIn(multiplyMatrix(view, found.matrix), { x: 0, y: 0, w: box.w, h: box.h }))
    if (area.w < 1 || area.h < 1) return undefined
    const { radius, zoom } = standOf(found, view)
    const round = geometry?.kind === "ellipse" ? Math.min(area.w, area.h) / 2 : radius
    const shade = shadowReach([...found.shadows.under, ...found.shadows.traced]) * zoom
    return { area, radius: round, reach: shade + overhang(found, { mover, view, beat, out: outAt(beat) }) }
  }
}

function joinIn({ before, after }: Shots, lasts: number): (beat: number) => Join {
  const { how, layer, side = "right", beats } = after.join
  if (how === "fade") return () => ({ how })
  if (how === "push") return () => ({ how, side })
  const cardAt = how === "back" ? cardIn(after, layer) : cardIn(before, layer)
  const own = (beat: number) => cardAt(how === "back" ? beat : lasts + beat)
  const usual = own((how === "back" ? beats : -beats) / 2)
  if (usual === undefined) return () => (how === "wipe" ? { how, side } : { how: "fade" })
  if (how === "wipe") return (beat) => ({ how, side, card: own(beat) ?? usual })
  return (beat) => ({ how, card: own(beat) ?? usual })
}

const only = (path: readonly Resolved[]): Resolved => {
  const [first, ...others] = path
  return others.length === 0 ? first! : { ...first!, clip: false, children: [only(others)] }
}

const apartFrom = (nodes: readonly Resolved[], id: string): Resolved[] =>
  nodes.flatMap((node) => (node.id === id ? [] : [{ ...node, children: apartFrom(node.children, id) }]))

const edge = 1e-6
const blends = 0.1

type Drawing = { readonly sheet: Layer; readonly at: Matrix }

type Paint = (shot: FlatShot, sees?: FlatShot) => Painter

export function joinerOf(shots: Shots, paint: Paint, tools: Tools) {
  const { before, after } = shots
  const { beats, ease, layer, how, lasts = before.beats } = after.join
  const { path } = tools
  const { size } = after
  const joinAt = joinIn(shots, lasts)
  const along = onceThere(ease)
  const pool = sheets(tools)
  const mean = meaner(pool)
  const lifted =
    how === "wipe" && layer !== undefined && "card" in joinAt(-beats / 2) ? pathTo(before.layers, layer) : null
  const bodiless = (lifted ?? []).slice(0, -1).map(({ id }) => {
    const tracks: readonly Track[] = [...(before.motion[id] ?? []), { keys: [{ at: 0, body: 0 }] }]
    return [id, tracks] as const
  })
  const winds = beats * Array.from({ length: 101 }, (_, at) => at / 100).find((time) => along(time) >= windsUp)!
  const opened = ({ band, ...shot }: FlatShot, id: string): FlatShot =>
    band === undefined
      ? shot
      : { ...shot, bands: { [id]: { from: band, at: lasts - beats / 2, beats: winds, ease: "even" } } }
  const painters = {
    before: lifted === null ? paint(before) : paint({ ...before, layers: apartFrom(before.layers, layer!) }, before),
    full: lifted === null ? null : paint(before),
    after: paint(after),
    carried:
      lifted === null
        ? null
        : paint(
            {
              ...opened(before, lifted[0]!.id),
              layers: [only(lifted)],
              motion: { ...before.motion, ...Object.fromEntries(bodiless) },
            },
            before,
          ),
  }
  const at = (beat: number) => joinedAt(joinAt(beat), size, clamp(along(beat / beats + 0.5), edge, 1 - edge))
  const placed = (shot: Laid["shot"], beat: number, wide: number): Matrix => {
    const [a, b, c, d, x, y] = at(beat).laid.find((each) => each.shot === shot)!.matrix
    return [a, b, c, d, (x * wide) / size.w, (y * wide) / size.w]
  }

  function layers(beat: number): readonly Placed[] {
    const { laid, carried } = at(beat)
    const shares: Matrix = [1 / size.w, 0, 0, 1 / size.h, 0, 0]
    const framed = (matrix: Matrix, { area, radius }: NonNullable<Laid["clip"]>): Cut => ({
      matrix: multiplyMatrix(multiplyMatrix(shares, matrix), by(area.x, area.y)),
      w: area.w,
      h: area.h,
      radius,
      oval: false,
    })
    const whole = { area: { x: 0, y: 0, ...size }, radius: 0 }
    const seen = ([a, b, c, d, x, y]: Matrix): Matrix => [a, b, c, d, x / size.w, y / size.w]
    const framesOf = ({ matrix, clip }: Laid) => [
      framed(matrix, whole),
      ...(clip === undefined ? [] : [framed(identityMatrix, clip)]),
    ]
    const [under, over] = laid[1].opacity < 0.5 ? laid.toReversed() : laid
    const placedOf = ({ shot, matrix, opacity, ...own }: Laid, behind: readonly Cut[]) =>
      painters[shot].placed(shots[shot].id, beat + (shot === "before" ? lasts : 0), seen(matrix)).map((each) => ({
        ...each,
        opacity: each.opacity * opacity,
        cuts: [...framesOf({ shot, matrix, opacity, ...own }), ...each.cuts],
        behind,
      }))
    const near = carried === undefined ? [] : (painters.carried?.placed(before.id, beat + lasts, seen(carried)) ?? [])
    return [...placedOf(under!, framesOf(over!)), ...placedOf(over!, []), ...near]
  }

  function draw(brush: Brush, room: Room, { open, close, most }: Moment): number {
    const { width, height } = room
    const unit = width / size.w
    const seen = ([a, b, c, d, x, y]: Matrix): Matrix => [a, b, c, d, x * unit, y * unit]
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

    const drawn = (painter: Painter, stands: (joined: Joined) => Matrix, offset: number, bare = false): Drawing => {
      const sheet = pool.take(region)
      const outer = seen(stands(middle))
      const back = invertMatrix(outer)
      const drifts = (beat: number) => multiplyMatrix(seen(stands(at(beat - offset))), back)
      const during = { open: open + offset, close: close + offset, most }
      painter.draw(sheet.brush, room, during, { outer, region, bare, drifts })
      return { sheet, at: back }
    }
    const matrixOf =
      (shot: Laid["shot"]) =>
      ({ laid }: Joined) =>
        laid.find((each) => each.shot === shot)!.matrix
    const lifts = 1 - smooth((open + close) / 2 / beats / blends + 0.5 / blends)
    const pictures = {
      before: drawn(painters.before, matrixOf("before"), lasts),
      after: drawn(painters.after, matrixOf("after"), 0),
    }
    const near =
      middle.carried === undefined || painters.carried === null
        ? null
        : drawn(painters.carried, ({ carried }) => carried ?? middle.carried!, lasts, true)

    const full = painters.full === null || lifts <= 0 ? null : drawn(painters.full, matrixOf("before"), lasts)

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
      if (full === null) return
      onto.brush.save()
      onto.brush.globalAlpha = lifts
      place(onto, full, laid[0].matrix)
      onto.brush.restore()
    }

    const onto: Layer = { brush, sheet: brush.canvas, region: frame }
    if (steps === 1) compose(onto, (open + close) / 2)
    else {
      const total = mean(frame, steps, { open, close, most }, compose)
      lay(onto, total)
      pool.give(total)
    }
    for (const each of [pictures.before, pictures.after, near, full]) if (each !== null) pool.give(each.sheet)
    return steps
  }

  return { draw, placed, layers }
}
