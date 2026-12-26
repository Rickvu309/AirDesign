import { multiplyMatrix, type Resolved } from "@airdesign/doom"
import { around, cornersIn, sightMatrix } from "../geometry.js"
import { moverOf, sightInto } from "../motion.js"
import { textOf } from "../plan/plan.js"
import { pathsIn } from "../plan/stand.js"
import type { Fault } from "../plan/when.js"
import { foundAt } from "../stood.js"
import { sizeOf } from "../worded.js"
import { lastBeat } from "./beats.js"
import type { Staged } from "./staged.js"

export type Jump = { readonly from: string; readonly to: string; readonly by: number }
export type Short = { readonly layer: string; readonly seconds: number; readonly needs: number }
export type ToldShot = {
  readonly id: string
  readonly faults: readonly Fault[]
  readonly carried?: number
  readonly jumps: readonly Jump[]
  readonly idle: readonly number[]
  readonly short: readonly Short[]
}

const near = 0.12
const still = 0.0015
const seen = 0.5
const effectWithin = 1
const reading = { step: 0.25, words: 3, letter: 0.04, each: 0.2, start: 0.2, opaque: 0.9 } as const

const wordsIn = (layer: Resolved) => textOf(layer).split(/\s+/).filter(Boolean).length

function placesIn({ shot, kept }: Staged) {
  const mover = moverOf(shot, kept.steered)
  const paths = pathsIn(shot.layers)
  const tall = shot.size.h / shot.size.w
  const placeAt = (id: string, beat: number) => {
    const found = foundAt(paths.get(id)!, mover, beat)
    const matrix = multiplyMatrix(sightMatrix(sightInto(shot, found.top, beat), 1, tall), found.matrix)
    const place = around(cornersIn(matrix, { x: 0, y: 0, w: found.node.box.w, h: found.node.box.h }))
    return { ...place, opacity: found.opacity, letter: Math.abs(matrix[3]) * sizeOf(found.node) }
  }
  return { paths, placeAt, tall }
}

type Places = ReturnType<typeof placesIn>

function jumpsInto(staged: Staged, before: Staged, now: Places, was: Places): readonly Jump[] {
  const pairs = staged.shot.same?.pairs ?? []
  const [left, came] = [new Set(pairs.map(([id]) => id)), new Set(pairs.map(([, id]) => id))]
  const carried = (path: readonly Resolved[], ids: ReadonlySet<string>) => path.some(({ id }) => ids.has(id))
  const jumps: Jump[] = []
  for (const [to, path] of now.paths) {
    const words = textOf(path.at(-1)!)
    if (words === "" || carried(path, came)) continue
    const alike = [...was.paths].filter(([, other]) => textOf(other.at(-1)!) === words && !carried(other, left))
    if (alike.length !== 1) continue
    const [from] = alike[0]!
    const [here, there] = [now.placeAt(to, 0), was.placeAt(from, before.shot.beats - lastBeat)]
    if (here.opacity < seen || there.opacity < seen) continue
    const by = Math.hypot(here.x - there.x, here.y - there.y, here.h - there.h)
    if (by > still && by < near) jumps.push({ from, to, by })
  }
  return jumps
}

function idleIn({ plan: { shot, spans, presses } }: Staged, joined: boolean): readonly number[] {
  const starts = (by: string) =>
    [...spans].flatMap(([layer, own]) => (layer === by ? [] : [...own.values()].map(({ start }) => start)))
  const looks = shot.camera.flatMap(({ at }) => (at === 0 ? [] : [at]))
  return presses.flatMap(({ at, by, on }) => {
    const soon = (beat: number) => beat >= at - lastBeat && beat <= at + effectWithin
    const pressed = [...(spans.get(on)?.values() ?? [])].filter(({ start }) => soon(start)).length
    const answered = [...starts(by), ...looks].filter(soon).length - (pressed === 1 ? 1 : 0)
    return answered > 0 || (joined && soon(shot.beats)) ? [] : [at]
  })
}

function shortIn({ plan: { spans }, shot }: Staged, { paths, placeAt, tall }: Places, bpm: number): readonly Short[] {
  const found: Short[] = []
  for (const [layer, path] of paths) {
    const words = wordsIn(path.at(-1)!)
    if (words < reading.words) continue
    const moving = path.flatMap(({ id }) => [...(spans.get(id)?.values() ?? [])])
    let [read, large] = [0, false]
    for (let beat = reading.step / 2; beat < shot.beats; beat += reading.step) {
      if (moving.some(({ start, end }) => beat > start && beat < end)) continue
      const { x, y, w, h, opacity, letter } = placeAt(layer, beat)
      const inside = x > -still && y > -still && x + w < 1 + still && y + h < tall + still
      if (opacity < reading.opaque || !inside) continue
      read += reading.step
      if (letter / tall >= reading.letter) large = true
    }
    const [seconds, needs] = [(read * 60) / bpm, reading.start + words * reading.each]
    if (large && seconds < needs) found.push({ layer, seconds, needs })
  }
  return found
}

export function toldOf(staged: readonly (Staged | undefined)[], bpm: number): readonly ToldShot[] {
  const places = new Map<Staged, Places>()
  const placesOf = (each: Staged) => {
    const held = places.get(each) ?? placesIn(each)
    places.set(each, held)
    return held
  }
  return staged.flatMap((each, at) => {
    if (each === undefined) return []
    const { plan, shot, before } = each
    return [
      {
        id: shot.id,
        faults: plan.faults,
        ...(before === undefined ? {} : { carried: shot.same?.pairs.length ?? 0 }),
        jumps: before === undefined ? [] : jumpsInto(each, before, placesOf(each), placesOf(before)),
        idle: idleIn(each, at < staged.length - 1),
        short: shortIn(each, placesOf(each), bpm),
      },
    ]
  })
}
