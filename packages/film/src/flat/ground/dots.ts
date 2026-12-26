import { mix, smooth, span } from "../../pose/numbers.js"
import type { Region } from "../brush.js"

type Wave = { readonly at: number; readonly x: number; readonly y: number }
export type Dot = { readonly x: number; readonly y: number; readonly r: number; readonly lit: number }

const apart = 1 / 22
const small = 0.055
const swells = 2.7
const reach = { far: 1.05, beats: 0.62 }
const lasts = 3
const ahead = 0.03

function litBy({ at, x, y }: Wave, dot: { readonly x: number; readonly y: number }, tall: number, beat: number) {
  const since = beat - at
  if (since <= 0 || since >= lasts) return 0
  const front = reach.far * tall * (1 - Math.exp(-since / reach.beats)) - ahead * tall
  const behind = front - Math.hypot(dot.x - x, dot.y - y)
  const edge = smooth(span(behind, -ahead * tall, 0.02 * tall)) * (1 - smooth(span(behind, 0.02 * tall, 0.3 * tall)))
  return edge * (1 - smooth(since / lasts))
}

export function dots(view: Region, tall: number, waves: readonly Wave[], beat: number): Dot[] {
  const pitch = tall * apart
  const first = (from: number) => Math.floor(from / pitch) + 0.5
  const found: Dot[] = []
  for (let row = first(view.y); (row - 0.5) * pitch < view.y + view.h; row += 1)
    for (let column = first(view.x); (column - 0.5) * pitch < view.x + view.w; column += 1) {
      const place = { x: column * pitch, y: row * pitch }
      const lit = Math.max(0, ...waves.map((wave) => litBy(wave, place, tall, beat)))
      found.push({ ...place, r: pitch * small * mix(1, swells, lit), lit })
    }
  return found
}
