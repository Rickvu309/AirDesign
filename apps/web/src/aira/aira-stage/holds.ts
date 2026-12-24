import type { Moves, World } from "./stage-world"

export function createHolds(
  { figure, ledge, props, said, still }: World,
  { footNear, dangle }: Moves,
  quiet: () => boolean,
) {
  const slideAt = (up: number) => (props.slide === undefined ? undefined : { x: props.slide.x, y: ledge.top() - up })
  return {
    ready: () => undefined,
    think: () => {
      const { side } = still
      Object.assign(figure.wish, {
        tilt: side * 0.5,
        headX: side * 0.9,
        headY: -0.2,
        lean: -side * 0.05,
        turn: side * 0.35,
      })
      if (Math.abs(figure.speedX) < 6 && figure.ground === ledge.ground)
        footNear(side > 0 ? 0 : 1, side * 4.6, 1.1, side * 0.7)
    },
    write: () => {
      figure.wish.look = { x: figure.x - 40, y: ledge.top() }
      figure.wish.headY = 0.4
      if (!quiet()) return
      figure.wish.lean = -0.12
      footNear(1, 9, 4, 0.5)
    },
    tend: () => {
      figure.wish.look = slideAt(12)
      figure.wish.crouch = 0.04
      if (!quiet()) return
      figure.wish.lean = -0.16
      footNear(0, -8.6, 4.4, 0.4)
    },
    check: () => {
      figure.wish.look = slideAt(14)
      Object.assign(figure.wish, { lean: 0.2, turn: -0.5, tilt: -0.45, size: 1.15, headX: -0.4 })
    },
    sit: () => {
      Object.assign(figure.wish, { grip: 15, tilt: 0.12, headY: -0.3 })
      dangle(3.7, 7.8)
    },
    stopped: () => {
      figure.wish.look = { x: figure.x - 14, y: ledge.top() + 20 }
    },
    failed: () => {
      Object.assign(figure.wish, { pale: 0.8, headX: -1.8, headY: 1.7, tilt: -0.42, size: 0.94, grip: 9 })
      dangle(2.1, 8.4)
    },
    ask: () => {
      figure.wish.look = { x: ledge.place.x + 40, y: ledge.top() + 30 }
      Object.assign(figure.wish, { lean: -0.06, headY: -1, tilt: -0.3, size: 1.2, crouch: 0.27, turn: 0 })
      footNear(0, -5, -3, 0.4)
    },
    lost: () => {
      Object.assign(figure.wish, { hollow: 1, headY: -3, stance: 0.62, size: 1.12 })
    },
    follow: () => {
      figure.wish.look = { x: said.caret - 4, y: ledge.top() + 24 }
      Object.assign(figure.wish, {
        lean: (Math.sign(said.caret - figure.x) || -1) * 0.1,
        crouch: 0.05,
        headY: 0.5,
      })
    },
  }
}

export type Holds = ReturnType<typeof createHolds>
