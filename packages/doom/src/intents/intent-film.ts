import { shotOf } from "../history/index.js"
import { scaledWrites, withoutGone } from "../shapes/index.js"
import {
  deckNode,
  deckOf,
  descendantsOf,
  filmWriteKey,
  type NodeId,
  propOf,
  shotBlock,
  slideRowAt,
} from "../model/index.js"
import { create, type Draft, onwards, put, stop } from "./intent-draft.js"
import type { Intent } from "./intent-read.js"
import { reshapedWrites } from "./intent-reshape.js"
import { compileSet } from "./intent-set.js"
import { addSlide } from "./intent-slide.js"
import type { StartRules } from "./start-rules.js"

type FilmIntent = Extract<Intent, { op: "film" }>

function shotFrame(draft: Draft, slide: NodeId): NodeId {
  const held = descendantsOf(draft.doom, slide).find((node) => shotOf(node) !== undefined)
  if (held !== undefined) return held.id
  const { w, h } = deckOf(draft.doom).size
  return create(draft, "frame", slide, { box: { x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false } })
}

export function compileFilm(
  draft: Draft,
  { entries = {}, shot, motion = new Map(), scaled, into }: FilmIntent,
  starts: StartRules,
): void {
  const deck = deckNode(draft.doom) ?? stop("missing")
  for (const [entry, value] of Object.entries(entries))
    draft.writes.push({ node: deck.id, prop: filmWriteKey(entry), value: value as never })
  for (const [layer, moves] of motion)
    draft.writes.push({ node: layer, prop: "motion", value: moves && withoutGone(moves) })
  if (scaled !== undefined) draft.writes.push(...scaledWrites(draft.doom, scaled.target, scaled.by))
  if (into !== undefined) draft.writes.push(...reshapedWrites(draft.doom, into))
  if (shot === undefined) return
  const { target, after, name, notes, props, timing } = shot
  const group = after === null ? slideRowAt(draft.doom, "first") : undefined
  const place = { ...(after === undefined ? {} : { after }), ...(group === undefined ? {} : { group }) }
  const slide = target ?? addSlide(draft, place, starts)
  if (name !== undefined || notes !== undefined)
    compileSet(onwards(draft), {
      op: "update",
      target: slide,
      ...(name === undefined ? {} : { name }),
      ...(notes === undefined ? {} : { notes }),
    })
  if (timing !== undefined) put(onwards(draft), slide, { timing })
  if (props === undefined) return
  const now = onwards(draft)
  const frame = shotFrame(now, slide)
  const origin = propOf(now.doom.nodes.get(frame), "origin")
  put(now, frame, { origin: { ...origin, block: shotBlock, props: props as never } })
}
