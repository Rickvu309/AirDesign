import type { Color, Hex, Timing } from "@airdesign/doom"
import type { MovingGround } from "../shot.js"
import { placeOf, type Where } from "./stand.js"
import { easeOf } from "./tracks.js"
import type { Fault, Spans } from "./when.js"

type Standing = {
  readonly spans: Spans
  readonly where: Where
  readonly presses: NonNullable<MovingGround["waves"]>
  readonly color: (color: Color) => Hex
  readonly beats: number
}

const solid = 7
const shortest = 0.01
const nearly = 1e-6

export function groundOf(
  { look, colors, side, turns = [] }: NonNullable<Timing["ground"]>,
  { spans, where, presses, color, beats }: Standing,
  faults: Fault[],
): MovingGround {
  const painted = (each: readonly Color[]) => {
    const all = each.map((one) => color(one).slice(0, solid) as Hex)
    return look === "dots" && all.length === 1 ? [...all, ...all] : all
  }
  const lost = (why: "gone-layer" | "still-layer", names: string) => {
    faults.push({ why, layer: "", names })
    return 0
  }
  const startOf = ({ at = 0, after }: (typeof turns)[number]) => {
    if (after === undefined) return at
    const own = [...(spans.get(after.layer) ?? [])].filter(([id]) => after.move === undefined || id === after.move)
    return own.length === 0 ? lost("still-layer", after.layer) : Math.max(...own.map(([, { end }]) => end))
  }
  const made = turns.map((turn) => {
    const start = Math.max(0, startOf(turn) + (turn.plus ?? 0))
    if (start >= beats) faults.push({ why: "turn-late", layer: "" })
    const stand = turn.layer === undefined ? undefined : where(turn.layer, start)
    if (turn.layer !== undefined && stand === undefined) lost("gone-layer", turn.layer)
    return {
      at: start,
      beats: Math.max(shortest, turn.feel === "cut" ? 0 : (turn.for ?? 1)),
      ease: easeOf(turn.feel),
      colors: painted(turn.colors),
      ...(turn.side === undefined ? {} : { side: turn.side }),
      ...(stand === undefined ? {} : { from: placeOf(stand) }),
    }
  })
  const inOrder = made.toSorted((one, other) => one.at - other.at)
  if (inOrder.some(({ at }, index) => index > 0 && at < inOrder[index - 1]!.at + inOrder[index - 1]!.beats - nearly))
    faults.push({ why: "turn-clash", layer: "" })
  return {
    kind: "moving",
    look,
    colors: painted(colors),
    ...(side === undefined ? {} : { side }),
    ...(made.length === 0 ? {} : { turns: made }),
    ...(look === "dots" ? { waves: presses.map(({ at, x, y }) => ({ at, x, y })) } : {}),
  }
}
