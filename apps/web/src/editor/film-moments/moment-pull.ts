import * as doom from "@airdesign/doom"
import type { ShotTimes } from "@airdesign/film/layers"
import type { Moment, Row } from "./happenings"

type Pulling = ReturnType<ShotTimes["pulled"]>
export type PullKind = Parameters<Pulling["roomOf"]>[0]
export type Limit = ReturnType<Pulling["roomOf"]>
type Shift = ReturnType<Pulling["shift"]>
export type HeldMoment = {
  readonly slide: doom.NodeId
  readonly index: number
  readonly kind: PullKind
  readonly value: number
  readonly past: number
}
export type Stands = Shift["lines"][number]

const near = { beat: 4, end: 6 } as const

const anchorOf = ({ kind: happens, at, line }: Moment, kind: PullKind) =>
  kind === "longer" ? line.end : happens === "pressed" ? at : line.start

type Around = { readonly rows: readonly Row[]; readonly from: number; readonly pixels: number }

export function snapsOf(moment: Moment, kind: PullKind, { rows, from, pixels }: Around) {
  const anchor = anchorOf(moment, kind)
  const ends = rows.flatMap(({ moment: { line } }) => (line.end <= anchor + 0.1 || kind === "longer" ? [line.end] : []))
  return (value: number, { least, most }: Limit) => {
    const at = anchor + value
    const beat = Math.round(from + at) - from
    const spots = [
      { spot: anchor, room: near.beat },
      ...ends.map((spot) => ({ spot, room: near.end })),
      { spot: beat, room: near.beat },
    ].filter(
      ({ spot, room }) => Math.abs(spot - at) * pixels <= room && spot - anchor >= least && spot - anchor <= most,
    )
    return spots.length === 0 ? value : spots[0]!.spot - anchor
  }
}

export const seenAt = (moment: Moment, kind: PullKind, now: Stands, value: number) =>
  kind === "longer" ? now.end : moment.seen + value

export function shiftOf(times: ShotTimes, { index, kind, value }: HeldMoment): Shift | undefined {
  const moment = times.moments[index]
  return moment && times.pulled(moment).shift(kind, value, times.moments)
}

export function momentWrites(view: doom.Doom, slide: doom.NodeId, { motion, timing }: Shift): readonly doom.Write[] {
  const stored = doom.propOf(view.nodes.get(slide), "timing")
  if (stored === undefined) return []
  const motions = Object.fromEntries(
    doom.descendantsOf(view, slide).flatMap((node) => {
      const own = doom.propOf(node, "motion")
      return own === undefined ? [] : [[node.id, own]]
    }),
  )
  const next = timing(stored)
  return [
    ...(doom.sameValue(next, stored) ? [] : [{ node: slide, prop: "timing", value: next } as const]),
    ...Object.entries(motion(motions)).flatMap(([id, value]) =>
      doom.sameValue(value, motions[id]) ? [] : [{ node: id as doom.NodeId, prop: "motion", value } as const],
    ),
  ]
}
