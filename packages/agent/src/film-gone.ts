import * as doom from "@airdesign/doom"

import { readsIn, spanOf } from "./acts/when.js"
import { movesUnder, writeMotion } from "./film-moves.js"
import { timingOf } from "./film-problems.js"
import { writeTiming } from "./film-timing.js"
import type { OperationContext } from "./operation.js"

type Look = NonNullable<doom.Timing["camera"]>[number]

const lastBeat = 256

function begun<Waiting extends Look | doom.Move>(one: Waiting, at: number): Waiting {
  const { with: _with, after: _after, before: _before, plus: _plus, ...kept } = one
  return { ...kept, at } as Waiting
}

async function keepBeats(at: OperationContext, targets: readonly unknown[]): Promise<number> {
  const { view } = at
  const asked = targets.flatMap((each) => (typeof each === "string" ? (view.nodes.get(each as doom.NodeId) ?? []) : []))
  const layers = asked.filter(({ type }) => type !== "slide")
  const gone = new Set(layers.flatMap(({ id }) => [id, ...doom.descendantsOf(view, id).map((under) => under.id)]))
  const reads = readsIn(view)
  const waits = (one: Look | doom.Move) => {
    const mark = one.with ?? one.after ?? one.before
    if (mark === undefined || !gone.has(mark.layer)) return false
    return reads.motionOf(mark.layer).moves.some(({ id }) => mark.move === undefined || id === mark.move)
  }
  const startOf = (layer: doom.NodeId, move: doom.Move) => Math.round(spanOf(reads, layer, move).start * 1_000) / 1_000
  let kept = 0
  const freed = <Waiting extends Look | doom.Move>(one: Waiting, start: () => number, first = 0): Waiting => {
    if (!waits(one)) return one
    const beat = start()
    if (beat < first || beat > lastBeat) return one
    kept += 1
    return begun(one, beat)
  }
  for (const shot of new Set(layers.flatMap(({ id }) => doom.slideOf(view, id) ?? []))) {
    const timing = timingOf(view, shot)
    if (timing === undefined) continue
    const movesOf = movesUnder(view, shot).filter(
      ([layer, { moves }]) => !gone.has(layer) && moves.some(waits) && !at.guarded(layer),
    )
    const motions = movesOf.map(([layer, motion]) => {
      const moves = motion.moves.map((move) => freed(move, () => startOf(layer, move)))
      return [layer, { ...motion, moves }] as const
    })
    if (motions.length > 0) await writeMotion(at, motions)
    const cameras = [timing, ...Object.values(timing.shapes ?? {})].flatMap(({ camera = [] }) => camera)
    if (!cameras.some(waits) || at.guarded(shot)) continue
    const steered = <Held extends { readonly camera?: readonly Look[] }>(held: Held): Held =>
      held.camera === undefined
        ? held
        : {
            ...held,
            camera: held.camera.map((look) => {
              const alone = { ...look, id: 0, ...(look.feel === "cut" ? { for: 0 } : {}) } as doom.Move
              return freed(look, () => startOf(shot, alone), 0.001)
            }),
          }
    const { shapes } = timing
    const own =
      shapes === undefined
        ? {}
        : { shapes: Object.fromEntries(Object.entries(shapes).map(([shape, held]) => [shape, steered(held)])) }
    await writeTiming(at, shot, { ...steered(timing), ...own })
  }
  return kept
}

export async function removeLayers(at: OperationContext, targets: readonly unknown[]): Promise<void> {
  const kept = await at.allOrNothing(async () => {
    const count = await keepBeats(at, targets)
    await at.edit({ targets, op: "remove" })
    return count
  })
  if (kept > 0)
    at.noted(() => [
      kept === 1
        ? "One move waited for a layer you removed. It keeps the beat it had."
        : `${String(kept)} moves waited for layers you removed. They keep the beats they had.`,
    ])
}
