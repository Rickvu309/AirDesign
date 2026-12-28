import type { Brush, Tools } from "./brush.js"
import { type Carried, carriedOver } from "./carried.js"
import type { Matrix } from "./geometry.js"
import { joinerOf } from "./join/joiner.js"
import type { Moment } from "./mean.js"
import { painterOf } from "./painter.js"
import type { FlatShot } from "./shot.js"
import type { Placed } from "./under.js"

type Room = { readonly width: number; readonly height: number }

export type Played = {
  readonly own: FlatShot
  readonly before: FlatShot | undefined
  readonly next: FlatShot | undefined
  readonly shot: FlatShot
  readonly kept: Partial<Omit<Carried, "shot">>
}

export function playedOf({ before, next, ...own }: FlatShot): Played {
  if (before === undefined || own.same === undefined) return { own, before, next, shot: own, kept: {} }
  const { shot, ...kept } = carriedOver(before, own, own.same)
  return { own, before, next, shot, kept }
}

export const drawnIn = ({ shot, kept, before, next }: Played): readonly FlatShot[] =>
  [shot, kept.bodies && { ...shot, layers: [...kept.bodies.values()] }, before, next].filter(
    (each) => each !== undefined,
  )

export function playerOf(
  { own, before, next, shot, kept }: Played,
  tools: Tools,
  assets: Parameters<typeof painterOf>[2],
) {
  const paint = (each: FlatShot, sees?: FlatShot) => painterOf(each, tools, assets, sees === undefined ? {} : { sees })
  const joined = (from: FlatShot | undefined, to: FlatShot | undefined) =>
    from === undefined || to?.join === undefined
      ? null
      : {
          half: to.join.beats / 2,
          lasts: to.join.lasts ?? from.beats,
          ...joinerOf({ before: from, after: { ...to, join: to.join } }, paint, tools),
        }
  const painter = painterOf(shot, tools, assets, kept)
  const [into, out] = [joined(before, own), joined(own, next)]

  function outerAt(beat: number): Matrix | undefined {
    if (into !== null && beat < into.half) return into.placed("after", beat, 1)
    if (out !== null && beat > out.lasts - out.half) return out.placed("before", beat - out.lasts, 1)
    return undefined
  }

  function draw(brush: Brush, room: Room, when: Moment): number {
    const { open, close } = when
    const middle = (open + close) / 2
    if (into !== null && middle < into.half) return into.draw(brush, room, when)
    if (out !== null && middle > out.lasts - out.half)
      return out.draw(brush, room, { ...when, open: open - out.lasts, close: close - out.lasts })
    return painter.draw(brush, room, when)
  }

  function placed(beat: number): readonly Placed[] {
    if (into !== null && beat < into.half) return into.layers(beat)
    if (out !== null && beat > out.lasts - out.half) return out.layers(beat - out.lasts)
    return painter.placed(before?.id ?? own.id, beat)
  }

  return { painter, draw, outerAt, placed }
}
