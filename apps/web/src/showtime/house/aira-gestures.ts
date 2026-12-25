export type Gesture = "rest" | "wave" | "raise" | "push" | "point" | "think" | "brow"
export type HandWish = {
  readonly x: number
  readonly y: number
  readonly angle: number
  readonly open: number
  readonly point?: number
  readonly thumbIn?: boolean
}

const up = -Math.PI / 2
const hangs = (side: 1 | -1, x: number, y: number, open: number): HandWish => ({
  x: side * x,
  y,
  angle: side > 0 ? 1.05 : Math.PI - 1.05,
  open,
  thumbIn: true,
})

export const gestures: Record<Gesture, (time: number) => readonly [HandWish, HandWish]> = {
  rest: () => [hangs(-1, 9, 2.6, 0.6), hangs(1, 9, 2.6, 0.6)],
  wave: (time) => {
    const sway = Math.sin(time * 15)
    return [
      { x: -8.3, y: 2.4, angle: 2.06, open: 0.8, thumbIn: true },
      { x: 8.8 + sway * 0.9, y: -6.2, angle: up + 0.3 + sway * 0.45, open: 1.1 },
    ]
  },
  raise: (time) => {
    const sway = Math.sin(time * 13)
    return [
      { x: -9 - sway, y: -7, angle: up - 0.3 - sway * 0.3, open: 1.1 },
      { x: 9 - sway, y: -7, angle: up + 0.3 - sway * 0.3, open: 1.1 },
    ]
  },
  push: () => [
    { x: -8.6, y: -5.5, angle: Math.PI + 0.5, open: 0.9 },
    { x: -7.8, y: 1.5, angle: Math.PI - 0.2, open: 0.9 },
  ],
  point: (time) => [
    { x: -9.4 - Math.max(0, Math.sin(time * 5)) * 0.8, y: -2.6, angle: Math.PI + 0.25, open: 0.2, point: 1 },
    hangs(1, 8, 3, 0.5),
  ],
  think: () => [hangs(-1, 8, 3, 0.6), { x: 5.6, y: -1.4, angle: up - 0.8, open: 0.2, point: 1 }],
  brow: () => [hangs(-1, 8, 3, 0.6), { x: 5.4, y: -7.4, angle: Math.PI + 0.25, open: 1 }],
}
