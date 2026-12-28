import { applyMatrix } from "@airdesign/doom"
import type { Region } from "../brush.js"
import { around, cornersIn, type Matrix, overlap, zoomOf } from "../geometry.js"
import { type Plan, textOf } from "../plan/plan.js"
import { inkOf, sizeOf } from "../worded.js"
import { tiny } from "./framing.js"
import type { Places } from "./places.js"
import { holds, type Plates } from "./plates.js"
import { bandsNow } from "./shown.js"
import { isSteady } from "./words.js"

export type Covered = {
  readonly words: readonly { readonly layer: string; readonly said: string }[]
  readonly by: readonly string[]
  readonly start: number
  readonly end: number
}

const lying = { step: 0.25, seconds: 0.3, some: 0.15, much: 0.4, all: 0.9, inside: 0.5, gap: 0.5, opaque: 0.7 } as const
const grid = { across: 24, down: [0, 0.25, 0.5, 0.75, 1] } as const

const pointsIn = (matrix: Matrix, { x, y, w, h }: Region) =>
  grid.down.flatMap((down) =>
    Array.from({ length: grid.across }, (_, at) =>
      applyMatrix(matrix, { x: x + ((at + 0.5) / grid.across) * w, y: y + down * h }),
    ),
  )

type Look = { readonly beat: number; readonly share: number; readonly by: readonly string[]; readonly stands: boolean }
type Run = Omit<Covered, "words"> & { readonly layer: string; readonly seconds: number }

function runsIn(looks: readonly Look[], layer: string, bpm: number): readonly Run[] {
  const runs: Look[][] = []
  for (const look of looks.filter(({ share }) => share > lying.some)) {
    const last = runs.at(-1)
    if (last !== undefined && look.beat - last.at(-1)!.beat <= lying.gap + lying.step / 2) last.push(look)
    else runs.push([look])
  }
  return runs.flatMap((run) => {
    const partly = ({ share }: Look) => share <= lying.all
    const lies = run.slice(run.findIndex(partly), run.findLastIndex(partly) + 1)
    const read = lies.filter(({ stands }) => stands)
    const seconds = (read.length * lying.step * 60) / bpm
    if (seconds < lying.seconds || !read.some(({ share }) => share >= lying.much)) return []
    const by = [...new Set(read.flatMap((each) => each.by))]
    return [{ layer, by, seconds, start: lies[0]!.beat - lying.step / 2, end: lies.at(-1)!.beat + lying.step / 2 }]
  })
}

type Seen = { readonly places: Places; readonly own: Places; readonly bpm: number }

export function coveredIn(
  { all, isHidden, clipsOf, layered, platesAt, isGhost }: Plates,
  { presses }: Plan,
  { places, own, bpm }: Seen,
): Covered | undefined {
  const { standAt, placeAt, beats, tall } = places
  const pointers = new Set(presses.flatMap(({ by, on }) => (by === on ? [] : [by])))
  const texts = all.flatMap((layer) => {
    const said = own.paths.has(layer.id) ? textOf(layer.path.at(-1)!).trim() : ""
    return said === "" ? [] : [{ ...layer, said }]
  })
  type Text = (typeof texts)[number]
  const looks = new Map<string, Look[]>()

  function lookAt(text: Text, beat: number): Look | undefined {
    const above = platesAt(beat).filter(
      ({ at, id }) =>
        at > text.at && own.paths.has(id) && !pointers.has(id) && !text.path.some((node) => node.id === id),
    )
    if (above.length === 0) return undefined
    const { found, matrix } = standAt(text.id, beat)
    if (found.opacity < lying.opaque || zoomOf(matrix) * sizeOf(found.node) < tiny) return undefined
    const lines = bandsNow(found, text.said).map((band) => ({ band, area: around(cornersIn(matrix, band)) }))
    const lids = above.filter(({ quads }) => lines.some(({ area }) => overlap(around(quads[0]!), area).w > 0))
    if (lids.length === 0) return undefined
    const clips = clipsOf(text, beat)
    const whole = lines.flatMap(({ band }) => pointsIn(matrix, band))
    const points = whole
      .filter((point) => point.x > 0 && point.x < 1 && point.y > 0 && point.y < tall)
      .filter((point) => clips.every((quad) => holds(quad, point)))
    if (points.length < lying.inside * whole.length) return undefined
    const under = points.map((point) => lids.filter(({ quads }) => quads.every((quad) => holds(quad, point))))
    const hidden = under.filter((each) => each.length > 0)
    if (hidden.length <= lying.some * points.length) return undefined
    const { x, y, w, h } = placeAt(text.id, beat)
    if (isGhost(text.at, inkOf(found), { x: x + w / 2, y: y + h / 2 }, platesAt(beat))) return undefined
    return {
      beat,
      share: hidden.length / points.length,
      by: hidden.flat().map(({ id }) => id),
      stands: isSteady(places, text.id, beat, bpm),
    }
  }

  for (let beat = lying.step / 2; beat < beats; beat += lying.step) {
    const shown = layered(texts, beat).filter((text) => !isHidden(text, beat))
    for (const text of shown) {
      if (shown.some(({ id, said }) => id !== text.id && said === text.said)) continue
      const look = lookAt(text, beat)
      if (look !== undefined) looks.set(text.id, [...(looks.get(text.id) ?? []), look])
    }
  }
  const runs = [...looks]
    .flatMap(([layer, own]) => runsIn(own, layer, bpm))
    .toSorted((one, other) => other.seconds - one.seconds)
  const [longest] = runs
  if (longest === undefined) return undefined
  const beside = runs.filter(({ start, end }) => start < longest.end && end > longest.start)
  return {
    words: texts.flatMap(({ id, said }) => (beside.some(({ layer }) => layer === id) ? [{ layer: id, said }] : [])),
    by: [...new Set(beside.flatMap(({ by }) => by))],
    start: longest.start,
    end: longest.end,
  }
}
