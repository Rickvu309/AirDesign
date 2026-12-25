import type { Copies } from "./beats.js"
import type { Standing } from "./standing.js"

const film = 36
const lens = 65
export const halfFilm = film / 2 / lens

export type Sized = { readonly width: number; readonly height: number; readonly unit: number }

export function planOf(
  { box, print, body, thick }: Standing,
  sheet: Sized,
  turn: number,
  copies: Copies,
  ratio: number,
) {
  const size = 1 / Math.max(body.right - body.left, body.high - body.low)
  const tall = (body.high - body.low) * size
  const broad = (body.right - body.left) * size
  const deep = 2 * thick * size
  const wide = ratio >= 1
  const [x, y] = [
    (box.x - print.x - print.width / 2) * sheet.unit,
    (box.y - print.y - print.height / 2) * sheet.unit,
  ] as const
  const from = [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)] as const
  const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))]
  const reach = [(sheet.width * cos + sheet.height * sin) / 2, (sheet.width * sin + sheet.height * cos) / 2] as const
  const to = wide
    ? ([reach[0] + broad * 0.58 + 0.04, from[1] + tall * 0.42] as const)
    : ([from[0] + broad * 0.18, reach[1] + deep + 0.22] as const)
  const stride = [broad * 1.12 + 0.03, Math.max(deep * 1.25, tall * 1.08)] as const
  const ways: boolean[] = []
  let [columns, rows] = [1, 1]
  while (ways.length < copies.doublings) {
    const shape = (columns * stride[0]) / (rows * stride[1])
    const sideways = ways.length === 0 ? wide : shape < (wide ? ratio / 1.78 : 0.2)
    ways.push(sideways)
    if (sideways) columns *= 2
    else rows *= 2
  }
  const fit = (span: number, rise: number) => (Math.max(span, rise * ratio) * lens) / film
  const near = fit(broad * 1.6, tall * 1.5)
  const both = wide ? fit((reach[0] + to[0] + broad * 0.5) * 1.1, tall * 1.75) : fit(sheet.width * 1.02, tall * 2.6)
  const full = Math.min(fit(columns * stride[0] * 0.6, 1), (rows * stride[1]) / (wide ? 0.82 : 1.65))
  return { reach, size, tall, broad, wide, from, to, stride, ways, columns, near, both, full }
}
export type Plan = ReturnType<typeof planOf>
