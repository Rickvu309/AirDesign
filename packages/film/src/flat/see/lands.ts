import { applyMatrix } from "@airdesign/doom"
import { textOf } from "../plan/plan.js"
import { forPhones, tiny } from "./framing.js"
import { oversIn } from "./over.js"
import { placesIn } from "./places.js"
import { holds, platesIn } from "./plates.js"
import { shownIn } from "./shown.js"
import type { Staged } from "./staged.js"

type Seen = { readonly words: boolean; readonly share: number; readonly long: number }
type Lands = {
  readonly seen: ReadonlyMap<string, Seen>
  readonly sizes: ReadonlyMap<string, number>
  readonly over: ReadonlySet<string>
  readonly inside: (id: string, ids: ReadonlySet<string>) => boolean
}
export type Lost = "hidden" | "crowded"

const looking = { step: 0.25, opaque: 0.5, across: 10, down: 10 } as const
const losing = { words: 0.85, things: 0.5, less: 0.1, smaller: 0.9, long: 0.5 } as const

function landsIn(staged: Staged, bpm: number): Lands {
  const [places, own] = [placesIn(staged.played), placesIn({ shot: staged.plan.shot, kept: {} })]
  const plates = platesIn(staged, places)
  const { all, isHidden, clipsOf, layered, platesAt } = plates
  const { beats, standAt, tall } = places
  const shownAt = shownIn(plates, places, own)
  const [seen, sizes] = [new Map<string, Seen>(), new Map<string, number>()]
  const look = (id: string, words: boolean, bare: number) => {
    const { share, long } = seen.get(id) ?? { share: 0, long: 0 }
    seen.set(id, { words, share: Math.max(share, bare), long: long + bare })
  }
  const things = all.filter(({ id, path }) => own.paths.has(id) && textOf(path.at(-1)!).trim() === "")

  for (let beat = looking.step / 2; beat < beats; beat += looking.step) {
    for (const { layer, bare, size, opacity, isGhost } of shownAt(beat)) {
      if (opacity < looking.opaque) continue
      look(layer, true, isGhost ? 0 : bare)
      if (bare >= losing.words && forPhones(tall)) sizes.set(layer, Math.max(sizes.get(layer) ?? 0, size))
    }
    for (const layer of layered(things, beat)) {
      if (isHidden(layer, beat)) continue
      const { found, matrix } = standAt(layer.id, beat)
      if (found.opacity < looking.opaque) continue
      const { w, h } = found.node.box
      const clips = clipsOf(layer, beat)
      const above = platesAt(beat).filter(
        (plate) => plate.at > layer.at && !own.paths.get(plate.id)?.some(({ id }) => id === layer.id),
      )
      const points = Array.from({ length: looking.across * looking.down }, (_, at) =>
        applyMatrix(matrix, {
          x: (((at % looking.across) + 0.5) / looking.across) * w,
          y: ((Math.floor(at / looking.across) + 0.5) / looking.down) * h,
        }),
      )
      const bare = points.filter(
        (point) =>
          point.x > 0 &&
          point.x < 1 &&
          point.y > 0 &&
          point.y < tall &&
          clips.every((quad) => holds(quad, point)) &&
          !above.some(({ quads }) => quads.every((quad) => holds(quad, point))),
      )
      look(layer.id, false, bare.length / points.length)
    }
  }
  return {
    seen,
    sizes,
    over: new Set(oversIn(plates, places, own, bpm).map(({ over, under }) => `${over} ${under}`)),
    inside: (id, ids) => own.paths.get(id)?.some((node) => ids.has(node.id)) === true,
  }
}

export function lostIn(was: Staged, now: Staged, bpm: number, moved: ReadonlySet<string>): Lost | null {
  const [before, later] = [landsIn(was, bpm), landsIn(now, bpm)]
  let lost: Lost | null = [...later.over].some((pair) => !before.over.has(pair)) ? "crowded" : null
  for (const [id, { words, share, long }] of before.seen) {
    const [left, own] = [later.seen.get(id) ?? { share: 0, long: 0 }, later.inside(id, moved)]
    const [less, brief] = [left.share < share - losing.less, left.long < losing.long * long]
    if (own && (brief || (less && left.share < losing.things))) return "hidden"
    if (words && (brief || (less && left.share < losing.words))) lost = "crowded"
  }
  const shrunk = [...later.sizes].some(
    ([id, size]) => size < tiny && size < losing.smaller * (before.sizes.get(id) ?? 0),
  )
  return shrunk ? "crowded" : lost
}
