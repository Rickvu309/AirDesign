import { childrenOf, type Node, type Paint, parentOf, propOf, sameValue } from "../model/index.js"
import { type Draft, living, put, stop } from "./intent-draft.js"
import { defaultsOf } from "./intent-place.js"
import type { Intent } from "./intent-read.js"

function showCard(draft: Draft, picture: Node, shown: boolean): void {
  const card = draft.doom.nodes.get(parentOf(picture)?.id as never)
  if (card?.type !== "frame" || childrenOf(draft.doom, card.id).some(({ type }) => type !== "shape")) return
  const { cardFill, cardInset: inset, cardRadius } = defaultsOf(draft)
  const [box, outer] = [propOf(picture, "box"), propOf(card, "box")]
  const layout = propOf(card, "layout")
  const padding = layout !== undefined && "padding" in layout ? layout.padding : undefined
  const inside =
    padding === undefined
      ? box?.x === inset && box.y === inset && outer?.w === box.w + 2 * inset && outer.h === box.h + 2 * inset
      : padding.t === inset && padding.l === inset
  const fills = [{ kind: "solid" as const, color: cardFill }]
  const now = shown ? [] : fills
  if (inside && propOf(card, "radius") === cardRadius && sameValue(propOf(card, "fills") ?? [], now))
    put(draft, card.id, { fills: shown ? fills : [] })
}

export function compileRepaint(draft: Draft, { target, from, to, card }: Extract<Intent, { op: "repaint" }>): void {
  const picture = living(draft, target, "target")
  const fills = propOf(picture, "fills") ?? []
  const shows = (paint: Paint) => paint.kind === "image" && paint.asset === from
  if (!fills.some(shows)) stop("shape", target, "fill", "missing")
  put(draft, target, { fills: fills.map((paint) => (shows(paint) ? { ...paint, asset: to } : paint)) })
  if (card !== undefined) showCard(draft, picture, card)
}
