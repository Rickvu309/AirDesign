import { clamp, mix, smooth, span } from "../../pose/numbers.js"
import { by as shifted, type Matrix } from "../geometry.js"
import type { Side } from "../shot.js"
import type { Area } from "../type-pieces.js"

type Size = { readonly w: number; readonly h: number }
type Frame = { readonly area: Area; readonly radius: number }
export type Card = Frame & { readonly reach: number }

export type Join =
  | { readonly how: "fade" }
  | { readonly how: "push"; readonly side: Side }
  | { readonly how: "wipe"; readonly side: Side; readonly card?: Card }
  | { readonly how: "grow" | "through" | "back"; readonly card: Card }

export type Laid = {
  readonly shot: "before" | "after"
  readonly matrix: Matrix
  readonly opacity: number
  readonly clip?: Frame
}

export type Joined = { readonly laid: readonly [Laid, Laid]; readonly carried?: Matrix }

const still: Matrix = [1, 0, 0, 1, 0, 0]
const ways = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] } as const
const turnsInto = { from: 0.06, to: 0.3 }

const arrives = 0.97
const arrived = (time: number) => clamp(time / arrives)

const whole = ({ w, h }: Size): Area => ({ x: 0, y: 0, w, h })
const plain = (shot: Laid["shot"]): Laid => ({ shot, matrix: still, opacity: 1 })

const onto = (from: Area, to: Area, fits: "covers" | "inside"): Matrix => {
  const scales = [to.w / from.w, to.h / from.h]
  const scale = fits === "covers" ? Math.max(...scales) : Math.min(...scales)
  return [
    scale,
    0,
    0,
    scale,
    to.x + to.w / 2 - (from.x + from.w / 2) * scale,
    to.y + to.h / 2 - (from.y + from.h / 2) * scale,
  ]
}

function grownTo({ area, radius }: Card, size: Size, time: number): Frame {
  const all = whole(size)
  const wide = area.w * (all.w / area.w) ** time
  const share = Math.abs(all.w - area.w) < 1e-6 ? time : (wide - area.w) / (all.w - area.w)
  return {
    area: {
      x: mix(area.x, all.x, share),
      y: mix(area.y, all.y, share),
      w: wide,
      h: mix(area.h, all.h, share),
    },
    radius: Math.max(0, radius * (wide / area.w) * (1 - clamp(share))),
  }
}

function pushed(side: Side, { w, h }: Size, time: number): Joined {
  const [across, down] = ways[side]
  const gone = clamp(time)
  return {
    laid: [
      { ...plain("before"), matrix: shifted(-across * w * gone, -down * h * gone) },
      { ...plain("after"), matrix: shifted(across * w * (1 - gone), down * h * (1 - gone)) },
    ],
  }
}

export const windsUp = 0.3
const covers = 1.12

function wiped(side: Side, card: Card | undefined, size: Size, time: number): Joined {
  const { w, h } = size
  const by = card?.area
  const [across, down] = ways[side]
  const level = across !== 0
  const all = level ? w : h
  const back = across + down > 0
  const middle = by === undefined ? [w / 2, h / 2] : [by.x + by.w / 2, by.y + by.h / 2]
  const near = by === undefined ? 1 : Math.max(1, (level ? h : w) * covers) / (level ? by.h : by.w)
  const half = by === undefined ? 0 : ((level ? by.w : by.h) / 2 + card!.reach) * Math.max(1, near)
  const [from, to] = back ? [all, -half] : [0, all + half]
  const up = by === undefined ? 1 : smooth(time / windsUp)
  const edge = mix(from, to, by === undefined ? arrived(time) : smooth((time - windsUp) / (1 - windsUp)))
  const cut = clamp(edge, 0, all)
  const area = level
    ? { x: back ? cut : 0, y: 0, w: back ? all - cut : cut, h }
    : { x: 0, y: back ? cut : 0, w, h: back ? all - cut : cut }
  const laid = [plain("before"), { ...plain("after"), clip: { area, radius: 0 } }] as const
  if (by === undefined) return { laid }
  const scale = mix(1, Math.max(1, near), up)
  const at = up < 1 ? mix(middle[level ? 0 : 1]!, from, up) : edge
  const other = mix(middle[level ? 1 : 0]!, (level ? h : w) / 2, up)
  const [x, y] = level ? [at, other] : [other, at]
  return { laid, carried: [scale, 0, 0, scale, x - middle[0]! * scale, y - middle[1]! * scale] }
}

function covering([wide, , , , x, y]: Matrix, { w, h }: Size): Matrix {
  const scale = Math.max(1, wide)
  const [middleX, middleY] = [(w / 2 - x) / wide, (h / 2 - y) / wide]
  const held = (at: number, whole: number) => Math.min(0, Math.max(whole * (1 - scale), whole / 2 - at * scale))
  return [scale, 0, 0, scale, held(middleX, w), held(middleY, h)]
}

function through(into: Card, size: Size, time: number, [outer, inner]: readonly [Laid["shot"], Laid["shot"]]): Joined {
  const card = grownTo(into, size, arrived(time))
  return {
    laid: [
      { ...plain(outer), matrix: covering(onto(into.area, card.area, "inside"), size) },
      {
        shot: inner,
        matrix: onto(whole(size), card.area, "covers"),
        opacity: smooth(span(time, turnsInto.from, turnsInto.to)),
        clip: card,
      },
    ],
  }
}

const opens = 0.08

function grown({ area, radius }: Card, size: Size, time: number): Joined {
  const middle = [area.x + area.w / 2, area.y + area.h / 2] as const
  const reach = Math.hypot(Math.max(middle[0], size.w - middle[0]), Math.max(middle[1], size.h - middle[1]))
  const gone = arrived(time)
  const w = mix(area.w, 2 * reach, gone)
  const h = mix(area.h, 2 * reach, gone)
  const clip = {
    area: { x: middle[0] - w / 2, y: middle[1] - h / 2, w, h },
    radius: Math.min(mix(radius, reach, gone), w / 2, h / 2),
  }
  return { laid: [plain("before"), { ...plain("after"), clip, opacity: smooth(gone / opens) }] }
}

export function joinedAt(join: Join, size: Size, time: number): Joined {
  if (time <= 0) return { laid: [plain("after"), plain("before")] }
  if (time >= 1) return { laid: [plain("before"), plain("after")] }
  if (join.how === "fade") return { laid: [plain("before"), { ...plain("after"), opacity: time }] }
  if (join.how === "push") return pushed(join.side, size, time)
  if (join.how === "wipe") return wiped(join.side, join.card, size, time)
  if (join.how === "grow") return grown(join.card, size, time)
  if (join.how === "through") return through(join.card, size, time, ["before", "after"])
  return through(join.card, size, 1 - time, ["after", "before"])
}
