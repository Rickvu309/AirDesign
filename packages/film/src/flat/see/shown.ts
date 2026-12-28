import { applyMatrix, numberFormOf } from "@airdesign/doom"
import { cornersIn } from "../geometry.js"
import { textOf } from "../plan/plan.js"
import type { Found } from "../stood.js"
import { linesIn, rowsFor } from "../type/broken.js"
import { written } from "../type/count.js"
import { writtenIn } from "../type/letters.js"
import { bandsOf, inkOf } from "../worded.js"
import type { Places } from "./places.js"
import { holds, type Plates, solidity } from "./plates.js"

export type Still = { readonly start: number; readonly end: number }
export type Shown = {
  readonly layer: string
  readonly said: string
  readonly size: number
  readonly opacity: number
  readonly bare: number
  readonly off: number
  readonly isGhost: boolean
}

const grid = { across: 20, down: [0.1, 0.5, 0.9] } as const
const own = 0.5
const brink = 0.002

export const piecesOf = ({ start, end }: Still, turns: readonly number[]): readonly Still[] => {
  const cuts = [start, ...turns.filter((at) => at > start && at < end).toSorted((one, other) => one - other), end]
  return cuts.slice(1).map((until, at) => ({ start: cuts[at]!, end: until }))
}

const shares = { left: 0, center: 0.5, right: 1, justify: 0 }

export function bandsNow({ node, now }: Pick<Found, "node" | "now">, said: string) {
  const [band, ...others] = bandsOf(node)
  if (band === undefined || node.text === null) return []
  const form = now.count === undefined ? undefined : numberFormOf(said)
  const counts = form && said.replace(form.text, written(now.count!, form))
  const chars = now.text === undefined ? counts : now.text.time < own ? now.text.from : now.text.to
  const lines = linesIn(chars ?? "")
  if (chars === undefined || (others.length > 0 && lines.length === 1)) return [band, ...others]
  const wide = [band, ...others].reduce((sum, { w }) => sum + w, 0)
  const { x: left, w: room, y: high, align } = node.text.lines[0]!
  const rows = rowsFor(writtenIn(node.text).rows, lines.length, node.box.h)
  return lines.flatMap((line, at) => {
    const w = (wide * line.length) / said.length
    return line.trim() === ""
      ? []
      : [{ ...band, w, x: left + (room - w) * shares[align], y: band.y - high + rows[at]!.y }]
  })
}

const linesNow = ({ found, matrix }: ReturnType<Places["standAt"]>, said: string, down: readonly number[]) =>
  bandsNow(found, said).map((band) =>
    down.flatMap((share) =>
      Array.from({ length: grid.across }, (_, at) =>
        applyMatrix(matrix, { x: band.x + ((at + 0.5) / grid.across) * band.w, y: band.y + share * band.h }),
      ),
    ),
  )

type Point = { readonly x: number; readonly y: number }
const within =
  (tall: number) =>
  ({ x, y }: Point) =>
    x > 0 && x < 1 && y > 0 && y < tall
const inwards = ({ x, y }: Point, tall: number): Point => ({
  x: Math.min(1 - brink, Math.max(brink, x)),
  y: Math.min(tall - brink, Math.max(brink, y)),
})

const hangs = /[gjpqyQ,;()[\]{}|@\u0323\u0327\u0328]/u
export function isWhole(stands: ReturnType<Places["standAt"]>, said: string, tall: number): boolean {
  const { text } = stands.found.now
  const lowest = [said, text?.from, text?.to].some((words) => hangs.test(words?.normalize("NFD") ?? "")) ? 1.3 : 1
  return linesNow(stands, said, [0, lowest]).flat().every(within(tall))
}

export function shownIn(lids: Plates, places: Places, alone: Places): (beat: number) => readonly Shown[] {
  const { placeAt, standAt, tall } = places
  const { all, isHidden, clipsOf, layered, platesAt, isGhost } = lids
  const words = all.flatMap((layer) => {
    const said = alone.paths.has(layer.id) ? textOf(layer.path.at(-1)!).trim() : ""
    return said === "" ? [] : [{ ...layer, said }]
  })
  const kept = new Map<number, readonly Shown[]>()

  function shownAt(beat: number): readonly Shown[] {
    const [plates, seen] = [platesAt(beat), layered(words, beat).filter((layer) => !isHidden(layer, beat))]
    return seen.flatMap((layer): Shown[] => {
      const { found, matrix } = standAt(layer.id, beat)
      const clips = clipsOf(layer, beat)
      const above = plates.filter(({ at, id }) => at > layer.at && !layer.path.some((node) => node.id === id))
      const lines = linesNow({ found, matrix }, layer.said, grid.down)
      if (lines.length === 0) return []
      const isUncovered = (point: Point) =>
        clips.every((quad) => holds(quad, point)) &&
        !above.some(({ quads }) => quads.every((quad) => holds(quad, point)))
      const points = lines.flat()
      const inPicture = within(tall)
      const bare = points.filter((point) => inPicture(point) && isUncovered(point))
      const cut = (point: Point) => !inPicture(point) && isUncovered(inwards(point, tall))
      const [one, , other] = cornersIn(matrix, { x: 0, y: 0, w: found.node.box.w, h: found.node.box.h })
      const middle = { x: (one!.x + other!.x) / 2, y: (one!.y + other!.y) / 2 }
      const isPainted = solidity(found.node) > own || (found.now.mark ?? 0) > own
      return [
        {
          layer: layer.id,
          said: layer.said,
          size: placeAt(layer.id, beat).letter * tall,
          opacity: found.opacity,
          bare: bare.length / points.length,
          off: Math.max(...lines.map((line) => line.filter(cut).length / line.length)),
          isGhost: !isPainted && isGhost(layer.at, inkOf(found), middle, plates),
        },
      ]
    })
  }

  return (beat) => {
    const shown = kept.get(beat) ?? shownAt(beat)
    kept.set(beat, shown)
    return shown
  }
}
