import * as doom from "@airdesign/doom"

import { handsOnTop } from "../film-hands.js"
import { handleOf, motionOf } from "../film-marks.js"
import { besidePose, changeMove, layerIn, moveFields, starts, writeMotion } from "../film-moves.js"
import { type Fields, wrongIn } from "../film-photos.js"
import { madeMoves } from "../film-rows.js"
import { defineOperation, type OperationContext, targeted } from "../operation.js"
import { readsIn, spanOf } from "../acts/when.js"

const unlike: ReadonlySet<string> = new Set(["at", "feel", "stay", "word"])

const changes = ({ from, to, steps = [] }: doom.Move) =>
  new Set([from, to, ...steps].flatMap((pose) => Object.keys(pose ?? {})).filter((name) => !unlike.has(name)))

const nearly = 1e-6

function besideOthers(view: doom.Doom, made: readonly (readonly [doom.NodeId, doom.Move])[]): readonly string[] {
  const reads = readsIn(view)
  const [first, ...more] = made.flatMap(([layer, { id }]) => {
    const { moves } = motionOf(view, layer)
    const move = moves.find((each) => each.id === id)
    if (move === undefined) return []
    const [now, own] = [spanOf(reads, layer, move), changes(move)]
    const others = moves.filter((each) => {
      const was = spanOf(reads, layer, each)
      return (
        each.id < move.id &&
        doom.sameValue(each.part ?? null, move.part ?? null) &&
        was.start < now.end - nearly &&
        now.start < was.end - nearly &&
        [...changes(each)].some((name) => own.has(name))
      )
    })
    return others.map((other) => {
      const alike = [...changes(other)].filter((name) => own.has(name)).join(", ")
      return { layer, alike, mine: String(move.id), theirs: String(other.id) }
    })
  })
  if (first === undefined) return []
  const { layer, alike, mine, theirs } = first
  const rest = more.map((each) => `${each.layer} (moves ${each.theirs} and ${each.mine})`).join(", ")
  return [
    `${layer} already changes ${alike} in move ${theirs}, and move ${mine} now does so at the same time. To change the first one instead: animate({ target: { layer: "${layer}", move: ${theirs} }, … }), and remove move ${mine}.${rest === "" ? "" : ` The same goes for ${rest}.`}`,
  ]
}

async function shownThenHidden(at: OperationContext, targets: readonly unknown[], { hide, ...asked }: Fields) {
  if (typeof hide !== "number") return wrongIn(at)("hide", "Beside show, give the beat on which it goes.")
  if (typeof asked.show === "number" && hide <= asked.show)
    return wrongIn(at)("hide", `It shows on beat ${String(asked.show)}, so it goes on a later one.`)
  const { every, order, near } = asked
  if (asked.show === true && !starts.some((name) => asked[name] !== undefined)) {
    at.noted(() => ["A layer is there from the start of its shot, so only hide was set."])
    const { show: _show, ...left } = asked
    return animated(at, { ...left, hide, targets })
  }
  const row = Object.fromEntries(Object.entries({ every, order, near }).filter(([, value]) => value !== undefined))
  return at.allOrNothing(async () => {
    const came = await animated(at, { ...asked, targets })
    const goes = await animated(at, { ...row, hide, targets })
    return [came, goes].flat()
  })
}

async function animated(at: OperationContext, fields: Fields): Promise<unknown> {
  const { targets, depth, plays, ...told } = targeted(fields)
  const listed = targets as readonly unknown[]
  const asked = besidePose(at, told, handleOf(listed[0]) === undefined, listed.length > 1)
  const all = asked.leave === undefined ? listed : listed.map((each) => handleOf(each)?.layer ?? each)
  if (all.length === 0) return wrongIn(at)("target", "Name the layer to move.")
  const beside = { ...(depth === undefined ? {} : { depth }), ...(plays === undefined ? {} : { plays }) }
  const handle = handleOf(all[0])
  if (handle !== undefined) {
    if (all.length > 1) wrongIn(at)("targets", "Change one move at a time. To move them all anew, give the layers.")
    await changeMove(at, handle, asked, beside)
    const { id } = at.node(handle.layer, "target")
    await handsOnTop(at, [id])
    return { ...handle, layer: id }
  }
  if (asked.show !== undefined && asked.hide !== undefined) return shownThenHidden(at, all, { ...asked, ...beside })
  const layers = [...new Set(all.map((target) => layerIn(at, target)))]
  const made = Object.keys(asked).length === 0 ? [] : await madeMoves(at, layers, asked)
  const written = layers.map((layer, index) => {
    const motion = motionOf(at.view, layer)
    const next = { ...motion, ...beside } as doom.Motion
    const [, move] = made[index] ?? []
    return [layer, move === undefined ? next : { ...next, moves: [...motion.moves, move] }] as const
  })
  await writeMotion(at, written)
  await handsOnTop(at, layers)
  at.noted((view) => besideOthers(view, made))
  const handles = made.map(([layer, { id }]) => ({ layer, move: id }))
  return handles.length === 1 ? handles[0] : handles
}

export const animate = defineOperation({
  name: "animate",
  fields: ["target", "targets", "depth", "plays", "show", "hide", "leave", "mask", ...moveFields],
  writes: true,
  product: "motion",
  guide: "film-moves",
  example: "animate({ target: get({ target: slide }).children[0], at: 1, from: { y: 40, opacity: 0 } })",
  run: animated,
})
