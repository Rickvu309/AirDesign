import { inShape, keptIn, shapesIn } from "../shapes/index.js"
import type { Doom, NodeId, Write } from "../model/index.js"
import { type Draft, draftOf, onwards } from "./intent-draft.js"
import type { Intent } from "./intent-read.js"

const resettles: ReadonlySet<Intent["op"]> = new Set(["group", "ungroup", "move"])

const placeless = (intent: Intent): Intent => {
  if (intent.op !== "move") return intent
  const { box: _box, ...kept } = intent
  return kept
}

export function resettled(
  draft: Draft,
  intent: Intent,
  minted: readonly NodeId[],
  compile: (draft: Draft, intent: Intent) => void,
): readonly Write[] {
  const shapes = resettles.has(intent.op) ? shapesIn(draft.doom) : []
  if (shapes.length === 0) return []
  const { boxes: _boxes, read: _read, ...reading } = draft.reading
  let after: Doom = onwards(draft).doom
  const writes = new Map<string, Write>()
  for (const shape of shapes) {
    const ids = [...minted]
    const laid = draftOf(inShape(draft.doom, shape), () => ids.shift() ?? draft.mint(), draft.placement, reading)
    compile(laid, placeless(intent))
    const kept = keptIn(after, shape, onwards(laid).doom)
    if ("why" in kept) continue
    const own: Write[] = [
      ...[...kept.motion].map(([node, value]): Write => ({ node, prop: "motion", value })),
      ...[...kept.timing].map(([node, value]): Write => ({ node, prop: "timing", value })),
    ]
    for (const write of own) writes.set(`${write.node} ${write.prop}`, write)
    after = onwards({ ...draft, doom: after, writes: own }).doom
  }
  return [...writes.values()]
}
