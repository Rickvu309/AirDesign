import { applyMatrix, type Resolved, sameValue } from "@airdesign/doom"
import { asPlayed, isFlat } from "../film.js"
import { around, cornersIn, sightMatrix, zoomOf } from "./geometry.js"
import { moverOf, type Now } from "./motion.js"
import { placedIn } from "./placed.js"
import { type Played, playedOf } from "./played.js"
import { loosened } from "./riding.js"
import type { FlatShot } from "./shot.js"
import { sighterOf } from "./sight.js"
import { lettersIn, stillOf } from "./still.js"
import { layersIn, type Placed } from "./under.js"
import { sizeOf, writtenArea } from "./worded.js"

type Moment = { readonly shot: string; readonly beat: number }

const step = 0.25
const calm = 0.2
const legible = { least: 0.022, well: 0.045 } as const
const mostParts = 24
const large = 0.06
const arrived = 0.9
const written = 0.99
const brink = 0.004
const cut = 0.97
const solid = 0.5
const thinnest = 0.001
const drifting = 4
const weights = { rests: 1, drifts: 0.9, moves: 0.3, joins: 0.05, cut: 0.6, small: 0.1, plain: 0.001 } as const
const enough = 0.8
const mostTold = 150
const mostLooks = 300
const mostChangeLooks = 40
const seenIn = { across: [0.08, 0.3, 0.5, 0.7, 0.92], down: [0.2, 0.5, 0.8] } as const

const eachIn = (nodes: readonly Resolved[]): Resolved[] => nodes.flatMap((node) => [node, ...eachIn(node.children)])
const isPicture = ({ fills, geometry }: Resolved) =>
  geometry?.kind === "icon" || fills.some(({ kind }) => kind === "image")
const inFrame = (at: number, long: number) =>
  long <= 0 ? Number(at >= 0 && at <= 1) : Math.max(0, Math.min(1, at + long) - Math.max(0, at)) / long

type Box = ReturnType<typeof around>
const touches = (one: Box, other: Box) =>
  one.x <= other.x + other.w && other.x <= one.x + one.w && one.y <= other.y + other.h && other.y <= one.y + one.h

function looksOf(played: Played, only: ReadonlySet<string> | null = null) {
  const { shot, kept, own, before } = played
  const mover = moverOf(shot, kept.steered)
  const sightOf = sighterOf(shot, moverOf(shot))
  const outAt = loosened(shot)
  const nodes = new Map(
    [before, own].flatMap((each) =>
      each === undefined ? [] : eachIn(each.layers).map((node) => [`${each.id} ${node.id}`, node] as const),
    ),
  )
  const nodeOf = ({ shot: from, id }: Placed) => nodes.get(`${from} ${id}`)
  const { w, h } = shot.size

  function hasCome(node: Resolved, beat: number) {
    const letters = Math.max(1, lettersIn(node, shot.motion[node.id] ?? []))
    const lines = node.text?.lines ?? []
    const words = lines.flatMap(({ runs }) =>
      runs
        .map(({ text }) => text)
        .join("")
        .split(/\s+/),
    )
    const parts = { letter: letters, word: words.length, line: lines.length, child: 1 }
    const isWhole = ({ typed, reveal }: Now) => typed >= written && reveal >= arrived
    const near = sizeOf(node)
    const isThere = (now: Now) => {
      const { x, y, scale, scaleX, scaleY, opacity, mask = 0 } = now
      const off = Math.max(Math.abs(x), Math.abs(y)) / near
      return isWhole(now) && Math.min(opacity, scale, scaleX, scaleY) >= arrived && off < (mask > solid ? 0.1 : 1)
    }
    const type = mover.type(node.id).flatMap(({ by, now }) => {
      const count = Math.max(1, by === undefined ? 1 : parts[by])
      const every = Math.ceil(count / mostParts)
      const some = Array.from({ length: Math.ceil(count / every) }, (_, at) => at * every)
      return [...some, count - 1].map((at) => now(at, count, beat))
    })
    return isWhole(mover.now(node.id, beat)) && type.every(isThere)
  }

  const boxOf = ({ matrix, w, h }: Placed) => around(cornersIn(matrix, { x: 0, y: 0, w, h }))
  const covers = (layer: Placed) => {
    const paint = Math.max(0, ...(nodeOf(layer)?.fills ?? []).map(({ opacity }) => opacity))
    return !layer.mask && paint * layer.opacity > solid
  }

  function told(layer: Placed, beat: number) {
    const node = nodeOf(layer)
    if (node === undefined || layer.mask || only?.has(node.id) === false || !hasCome(node, beat)) return []
    const { text } = node
    if (text === null && !isPicture(node) && node.fills.length + node.strokes.length === 0) return []
    const area = text === null ? { x: 0, y: 0, w: layer.w, h: layer.h } : writtenArea(node)
    const box = around(cornersIn(layer.matrix, area))
    const [across, down] = [inFrame(box.x, box.w), inFrame(box.y, box.h)]
    if (!(across * down > 0)) return []
    const sides = [box.w * across, box.h * down].map((side) => Math.max(thinnest, side))
    const share = Math.sqrt(sides[0]! * sides[1]!) * layer.opacity
    const isCut = (text !== null || only !== null) && Math.min(across, down) < cut
    if (text === null) {
      const weight = isPicture(node) && Math.min(box.w, box.h) >= large ? 1 : weights.plain
      return [{ layer, area, isCut, worth: weight * share }]
    }
    const reads = (zoomOf(layer.matrix) * sizeOf(node) - legible.least) / (legible.well - legible.least)
    return [{ layer, area, isCut, worth: isCut ? share : Math.min(1, Math.max(weights.small, reads)) * share }]
  }

  return (beat: number) => {
    const scene = { shot, before: before?.id ?? own.id, mover, out: outAt(beat), ...kept }
    const placed = placedIn({ ...scene, viewOf: (id) => sightMatrix(sightOf(id, beat), 1, h / w) }, beat)
    const all = layersIn(placed)
      .layers.flatMap((layer) => told(layer, beat))
      .toSorted((one, other) => other.worth - one.worth)
      .slice(0, mostTold)
    return {
      atMost: all.reduce((sum, { isCut, worth }) => sum + worth * (isCut ? weights.small : 1), 0),
      exactly() {
        const lids = placed.flatMap((layer, at) => (covers(layer) ? [{ layer, at, box: boxOf(layer) }] : []))
        let [whole, lost] = [0, 0]
        for (const { layer, area, isCut, worth } of all) {
          const own = placed.indexOf(layer)
          const box = around(cornersIn(layer.matrix, area))
          const above = lids.filter((lid) => lid.at > own && touches(lid.box, box))
          const { under } = layersIn([layer, ...above.map((lid) => lid.layer)])
          const spots = seenIn.across.flatMap((x) =>
            seenIn.down.map((y) => applyMatrix(layer.matrix, { x: area.x + area.w * x, y: area.y + area.h * y })),
          )
          const shown = spots.filter(
            ({ x, y }) => x >= brink && y >= brink && x <= 1 - brink && y <= 1 - brink && under(x, y)[0] === layer,
          )
          const seen = (worth * shown.length) / spots.length
          if (isCut) lost += seen
          else whole += seen
        }
        return Math.max(whole * (lost > 0 ? weights.cut : 1) - lost, weights.small * (whole + lost))
      },
    }
  }
}

type Stand = "rests" | "drifts" | "moves" | "joins"

const spread = (beats: readonly number[], every: number) =>
  Array.from({ length: Math.ceil(beats.length / every) }, (_, part) => {
    const some = beats.slice(part * every, (part + 1) * every)
    return some[Math.floor(some.length / 2)]!
  })

function standsIn(played: Played) {
  const { shot } = played
  const [rests, drifts, stays] = [
    { ...shot, ground: null },
    { ...shot, ground: null, camera: [] },
    { ...shot, ground: null, camera: [], motion: {} },
  ].map((each) => stillOf({ ...played, shot: each }))
  return (beat: number): Stand => {
    const holds = (still = rests) => still!(beat - calm, beat + calm)
    if (holds(rests)) return "rests"
    if (holds(drifts)) return "drifts"
    return holds(stays) ? "moves" : "joins"
  }
}

function beatsIn(played: Played): readonly { readonly beat: number; readonly stand: Stand }[] {
  const { shot } = played
  const standAt = standsIn(played)
  const runs: { readonly stand: Stand; readonly beats: number[] }[] = []
  for (let at = 0; at < Math.ceil(shot.beats / step); at++) {
    const beat = Math.min(shot.beats, (at + 0.5) * step)
    const stand = standAt(beat)
    const last = runs.at(-1)
    if (last?.stand === stand) last.beats.push(beat)
    else runs.push({ stand, beats: [beat] })
  }
  return runs.flatMap(({ stand, beats }) =>
    spread(beats, stand === "rests" ? beats.length : drifting).map((beat) => ({ beat, stand })),
  )
}

type Look = { readonly shot: string; readonly beat: number; readonly stand: Stand }
type Sought = Look & { readonly atMost: number; readonly exactly: () => number }
type Best = Moment & { readonly worth: number }

function soughtIn(shot: string, lookAt: ReturnType<typeof looksOf>, { beat, stand }: Omit<Look, "shot">): Sought {
  const { atMost, exactly } = lookAt(beat)
  const weight = weights[stand]
  return { shot, beat, stand, atMost: atMost * weight, exactly: () => exactly() * weight }
}

function bestOf(looks: readonly Sought[], most = mostLooks): Best | null {
  let best: Best | null = null
  for (const { shot, beat, atMost, exactly } of looks
    .toSorted((one, other) => other.atMost - one.atMost)
    .slice(0, most)) {
    if (best !== null && best.worth >= atMost) break
    const worth = exactly()
    if (best === null || worth > best.worth) best = { shot, beat, worth }
  }
  return best
}

export function momentIn(shots: readonly FlatShot[]): Moment | null {
  const best = bestOf(
    shots.flatMap((shot) => {
      const played = playedOf(shot)
      const lookAt = looksOf(played)
      return beatsIn(played)
        .toReversed()
        .map((look) => soughtIn(shot.id, lookAt, look))
    }),
  )
  return best === null ? null : { shot: best.shot, beat: best.beat }
}

const idsIn = (nodes: readonly Resolved[]) => eachIn(nodes).map(({ id }) => id)

function changedIn(was: FlatShot, now: FlatShot): ReadonlySet<string> {
  const old = new Map(eachIn(was.layers).map((node) => [node.id, node]))
  return new Set(
    eachIn(now.layers).flatMap((node) => {
      const { children, ...own } = node
      const { children: _, ...before } = old.get(node.id) ?? { children: [] }
      const carried = ({ box, clip, opacity }: Partial<Resolved>) => ({ box, clip, opacity })
      const moves = !sameValue(now.motion[node.id], was.motion[node.id])
      if (moves || !sameValue(carried(own), carried(before))) return [node.id, ...idsIn(children)]
      return sameValue(own, before) ? [] : [node.id]
    }),
  )
}

type Change = { readonly was: FlatShot; readonly now: FlatShot }

export function changeSeenAt(
  film: Parameters<typeof asPlayed>[0],
  changes: readonly Change[],
  rests: Moment,
): Moment | null {
  const all = changes.flatMap(({ was, now }) => {
    const shot = asPlayed(film, now)
    if (!isFlat(shot)) return []
    const played = playedOf(shot)
    return [{ played, lookAt: looksOf(played, changedIn(was, now)) }]
  })
  const best = bestOf(
    all.flatMap(({ played, lookAt }) =>
      beatsIn(played)
        .toReversed()
        .map((look) => soughtIn(played.own.id, lookAt, look)),
    ),
    mostChangeLooks,
  )
  if (best === null || best.worth <= 0) return null
  const here = all.find(({ played }) => played.own.id === rests.shot)
  const seen =
    here === undefined || standsIn(here.played)(rests.beat) === "joins" ? 0 : here.lookAt(rests.beat).exactly()
  return seen >= best.worth * enough ? null : { shot: best.shot, beat: best.beat }
}
