import { channels, contrastRatio, type Hex, type Resolved } from "@airdesign/doom"
import { cornersIn } from "../geometry.js"
import { framesAt } from "../plan/out.js"
import type { Spot } from "../stood.js"
import { onlyColor } from "../worded.js"
import type { Places } from "./places.js"
import type { Staged } from "./staged.js"
import { hiding } from "./words.js"

const covers = 0.7
const ghost = 1.5

type Quad = readonly Spot[]

export function holds(quad: Quad, { x, y }: Spot): boolean {
  const sides = quad.map((from, at) => {
    const to = quad[(at + 1) % quad.length]!
    return (to.x - from.x) * (y - from.y) - (to.y - from.y) * (x - from.x)
  })
  return sides.every((side) => side >= 0) || sides.every((side) => side <= 0)
}

function covering(fill: Resolved["fills"][number]): number {
  if (fill.kind !== "gradient") return fill.opacity
  const stops = fill.stops.map(({ at, opacity = 1 }) => ({ at, opacity }))
  const ends = [{ ...stops[0]!, at: 0 }, ...stops, { ...stops.at(-1)!, at: 1 }]
  const whole = ends.slice(1).reduce((sum, { at, opacity }, before) => {
    const from = ends[before]!
    return sum + ((at - from.at) * (opacity + from.opacity)) / 2
  }, 0)
  return fill.opacity * whole
}

export const solidity = ({ fills }: Resolved) => 1 - fills.reduce((open, fill) => open * (1 - covering(fill)), 1)

export function platesIn(staged: Staged, { paths, standAt }: Places) {
  const all = [...paths].map(([id, path], at) => ({ id, at, path, hidden: hiding(staged, path) }))
  type Layer = (typeof all)[number]

  const isHidden = ({ hidden }: Layer, beat: number) =>
    hidden.some(({ start, end, comes, goes }) => (comes || beat > start) && (goes || beat < end))

  const { out = [] } = staged.plan.shot
  const clipsOf = ({ path }: Pick<Layer, "path">, beat: number): readonly Quad[] =>
    framesAt(out, path, beat).frames.map(({ id }) => {
      const { found, matrix } = standAt(id, beat)
      return cornersIn(matrix, { x: 0, y: 0, w: found.node.box.w, h: found.node.box.h })
    })
  function layered<Each extends Pick<Layer, "at" | "path">>(layers: readonly Each[], beat: number): readonly Each[] {
    const lifted = layers.map((layer) =>
      framesAt(out, layer.path, beat).isOut ? { ...layer, at: layer.at + all.length } : layer,
    )
    return lifted.toSorted((one, other) => one.at - other.at)
  }

  const platesOf = (beat: number) =>
    layered(all, beat).flatMap((layer) => {
      if (solidity(layer.path.at(-1)!) < covers || isHidden(layer, beat)) return []
      const { found, matrix } = standAt(layer.id, beat)
      const { box, fills } = found.node
      if (found.opacity * solidity(found.node) < covers) return []
      const quads = [cornersIn(matrix, { x: 0, y: 0, w: box.w, h: box.h }), ...clipsOf(layer, beat)]
      return [{ at: layer.at, id: layer.id, quads, color: found.now.fill ?? onlyColor(fills) }]
    })

  const kept = new Map<number, ReturnType<typeof platesOf>>()
  function platesAt(beat: number) {
    const plates = kept.get(beat) ?? platesOf(beat)
    kept.set(beat, plates)
    return plates
  }

  const { ground } = staged.plan.shot
  function isGhost(
    at: number,
    ink: Hex | undefined,
    middle: Spot,
    plates: Readonly<ReturnType<typeof platesOf>>,
  ): boolean {
    const beneath = plates.findLast((plate) => plate.at < at && plate.quads.every((quad) => holds(quad, middle)))
    const color = beneath === undefined ? ground?.kind === "solid" && ground.color : beneath.color
    return !!ink && !!color && contrastRatio(channels(ink), channels(color)) < ghost
  }

  return { all, isHidden, clipsOf, layered, platesAt, isGhost }
}
export type Plates = ReturnType<typeof platesIn>
export type Plate = ReturnType<Plates["platesAt"]>[number]
