import type { Placed } from "@/present/cubes/cube-space"

export type Shot = { readonly turn: number; readonly tilt: number; readonly close: number }
export type Way = 1 | -1

const wide = { turn: 70, tilt: 24, close: 0.45 }
const pass = { turn: 42, tilt: 12, close: 0.3 }
const leave = { turn: 26, tilt: 8, close: 0.3 }
const steepest = 78

export const held: Shot = { turn: 0, tilt: 0, close: 0 }
const part = ({ turn, tilt, close }: Shot, share: number, way: Way): Shot => ({
  turn: turn * share * way,
  tilt: tilt * share,
  close: close * share,
})

const landing = (share: number) => (1 - share) ** 2 * (1 + 2 * share)
const passing = (share: number) => 16 * share ** 2 * (1 - share) ** 2

export function shotAt(act: string, share: number, way: Way): Shot {
  if (act === "build") return part(wide, landing(share), way)
  if (act === "fly") return part(pass, passing(share), way)
  if (act === "drop") return part(leave, share ** 2, way)
  return held
}

export const joined = (one: Shot, two: Shot): Shot => ({
  turn: one.turn + two.turn,
  tilt: one.tilt + two.tilt,
  close: one.close + two.close,
})

export const eased = (shot: Shot, seconds: number): Shot => part(shot, Math.exp(-seconds * 5), 1)

export function filmed({ view, x, y }: Placed, { turn, tilt, close }: Shot): Placed {
  const away = view.away * (1 - close)
  return {
    view: {
      ...view,
      turn: view.turn + turn,
      tilt: tilt <= 0 ? view.tilt + tilt : Math.max(view.tilt, Math.min(steepest, view.tilt + tilt)),
      away,
      scale: (view.scale * view.away) / away,
    },
    x,
    y,
  }
}
