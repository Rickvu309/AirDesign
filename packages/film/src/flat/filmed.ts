import { invertMatrix, multiplyMatrix, type Resolved } from "@airdesign/doom"
import { lay, type Layer, type Region, type Sheets, swap } from "./brush.js"
import { around, cornersIn, grown, joined, type Matrix, shared } from "./geometry.js"
import { meaner, type Moment, noticed, stepsFor } from "./mean.js"
import type { Mover } from "./motion.js"
import { posed } from "./posed.js"
import type { reacher } from "./reach.js"
import { movedBy, smearer, squeezes, travels, type Way } from "./smear.js"

export type At = {
  readonly layer: Layer
  readonly under?: readonly Layer[]
  readonly matrix: Matrix
  readonly beat: number
  readonly way?: Way
  readonly clipped?: string
}
export type Drawing = (at: At) => void

type Window = {
  readonly own: Way
  readonly within: Way
  readonly nodes: readonly Resolved[]
  readonly all: readonly Resolved[]
}

const calm = 0.12
const smoothly = 64

export const inGroup = (at: At, layer: Layer): At => ({ ...at, layer, under: [...(at.under ?? []), at.layer] })

export function filmer(mover: Mover, { reachOf, furthest }: ReturnType<typeof reacher>, pool: Sheets) {
  const [mean, smear] = [meaner(pool), smearer(pool)]
  let moment: Moment = { open: 0, close: 0, most: 1 }
  let copies = 1

  const begin = (when: Moment) => {
    moment = when
    copies = 1
  }
  const middle = () => (moment.open + moment.close) / 2
  const farthest = (nodes: readonly Resolved[], way: Way) => furthest(nodes, way, moment)

  const standing =
    (source: Resolved, way: Way): Way =>
    (beat) =>
      posed(source, mover.now(source.id, beat), way(beat)).matrix

  const reachIn = (nodes: readonly Resolved[], way: Way): Region =>
    nodes
      .flatMap((node) => [moment.open, middle(), moment.close].map((beat) => reachOf(node, way(beat), beat)))
      .reduce(joined)

  function heldBy(own: Way, way: Way): Way {
    const rests = own(middle())
    return (beat) => multiplyMatrix(multiplyMatrix(rests, invertMatrix(own(beat))), way(beat))
  }

  const shownIn = (region: Region, way: Way): Region =>
    [moment.open, moment.close]
      .map((beat) => around(cornersIn(multiplyMatrix(way(middle()), invertMatrix(way(beat))), region)))
      .reduce(joined, region)

  const turns = (own: Way) => movedBy(own, moment) !== null
  const rides = (nodes: readonly Resolved[], own: Way, way: Way) => farthest(nodes, heldBy(own, way)) < noticed

  const rests = (own: Way, reach: Region) => {
    const moved = movedBy(own, moment)
    return moved === null || !travels(moved, reach)
  }

  function smeared(at: At, own: Way, reach: Region, draw: Drawing) {
    const { way: _, ...still } = at
    const moved = movedBy(own, moment)
    if (moved === null || !travels(moved, reach)) {
      draw(still)
      return
    }
    const steps = smear(at.layer, reach, moved, (into, before) => {
      draw({ ...inGroup(still, into), matrix: multiplyMatrix(before, at.matrix) })
    })
    copies = Math.max(copies, steps)
  }

  function exactly(at: At, way: Way, nodes: readonly Resolved[], draw: Drawing) {
    const { way: _, ...still } = at
    const most = moment.most > 1 ? Math.min(smoothly, moment.most * 8) : 1
    const steps = stepsFor(farthest(nodes, way), most)
    copies = Math.max(copies, steps)
    if (steps === 1) {
      draw(still)
      return
    }
    const { layer } = at
    const region = shared(grown(reachIn(nodes, way), 2), layer.region)
    if (region.w === 0) return
    const total = mean(region, steps, moment, (into, beat) => {
      lay(into, layer)
      into.brush.globalAlpha = layer.brush.globalAlpha
      draw({ ...still, layer: into, matrix: way(beat), beat })
    })
    swap(layer, total)
    pool.give(total)
  }

  function windowed(at: At, { own, within, nodes, all }: Window, draw: Drawing): boolean {
    const { way } = at
    if (way === undefined || rests(own, reachIn(all, way))) return false
    const world = farthest(nodes, within)
    if (world < noticed) return false
    if (squeezes(own, moment) || farthest(nodes, heldBy(own, within)) > world * calm) {
      exactly(at, way, all, draw)
      return true
    }
    const held = heldBy(own, way)
    const back = invertMatrix(at.matrix)
    smeared(at, own, reachIn(all, held), (into) => {
      const moves = multiplyMatrix(into.matrix, back)
      draw({ ...into, way: (beat) => multiplyMatrix(moves, held(beat)) })
    })
    return true
  }

  return {
    begin,
    copies: () => copies,
    exactly,
    farthest,
    moment: () => moment,
    reachIn,
    rests,
    rides,
    shownIn,
    smeared,
    standing,
    turns,
    windowed,
  }
}
