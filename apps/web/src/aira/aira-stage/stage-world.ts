import { clamp, type Point } from "@/motion/motion"
import type { Figure, Ground, Leap } from "./figure"
import type { Ledge } from "./ledge"
import type { Landing, Props } from "./props"
import { limit, smooth } from "@/motion/springs"

export const onLedge = 1.3
export const atHome = 40 / 24
export const homeFeet = 21.5

export type TypedWord = { readonly text: string; readonly x: number; readonly y: number; readonly width: number }
export type Act = Generator<undefined, void, undefined>

export type World = {
  readonly figure: Figure
  readonly ledge: Ledge
  readonly props: Props
  readonly home: { left: number; right: number; y: number; at: (x: number) => number; hidden: boolean }
  readonly time: { now: number; asleepUntil: number }
  readonly said: { caret: number; at: number; requests: number }
  readonly still: { hold: () => void; side: 1 | -1 }
  readonly hideHint: (hidden: boolean) => void
  readonly landing: (row: number) => Landing
  readonly landed: (row: number) => void
  readonly doneRows: () => readonly number[]
}

export function createMoves(world: World) {
  const { figure, ledge, home, time } = world

  function* during(lasts: number, each: (part: number, time: number) => void = () => undefined): Act {
    const from = time.now
    while (time.now - from < lasts) {
      each(clamp((time.now - from) / lasts), time.now - from)
      yield
    }
  }

  function* rest(lasts: number): Act {
    time.asleepUntil = time.now + lasts
    while (time.now < time.asleepUntil) yield
    time.asleepUntil = 0
  }

  function* landing(): Act {
    while (figure.flight !== undefined) yield
  }

  function* leap({ coil = 0.09, ...to }: Omit<Leap, "ground" | "unit"> & Partial<Leap> & { coil?: number }): Act {
    yield* landing()
    figure.goal = figure.x
    const way = Math.sign(to.x - figure.x)
    yield* during(coil, (part) => {
      figure.wish.crouch = 0.42 * smooth(part)
      figure.wish.lean = way * 0.12
      figure.wish.headY = 0.8 * part
    })
    figure.leap({ ground: ledge.ground, unit: onLedge, ...to })
    yield* landing()
  }

  function* toLedge(x: number): Act {
    yield* landing()
    if (figure.ground === ledge.ground) return
    if (figure.ground !== home) {
      yield* leap({ x: figure.x + 20, up: 8, coil: 0.05 })
      return
    }
    if (home.hidden) {
      yield* leap({ x, up: 26, pose: "tuck", coil: 0 })
      return
    }
    const side = x < figure.x ? ledge.ground.left : ledge.ground.right
    const spin = Math.sign(side - figure.x)
    yield* leap({ x: side, up: 24, spin, pose: "tuck", pull: 2500, coil: 0.13, swoop: true })
  }

  function* go(x: number, fastest = 150, each: () => void = () => undefined): Act {
    const to = () => clamp(x, figure.ground.left, figure.ground.right)
    figure.fastest = fastest
    figure.goal = to()
    while (Math.abs(to() - figure.x) > 1.5) {
      figure.goal = to()
      each()
      yield
    }
  }

  function foot(index: 0 | 1, x: number, y: number, knee: number) {
    figure.wish.feet[index] = { x, y, knee }
  }

  const footNear = (index: 0 | 1, across: number, up: number, knee: number) => {
    const unit = figure.scale()
    foot(index, figure.x + across * unit, ledge.ground.at(figure.x) - up * unit, knee)
  }

  function dangle(wide: number, low: number) {
    const unit = figure.scale()
    figure.wish.sit = true
    figure.wish.turn = 0
    foot(0, figure.x - wide * unit, figure.y + low * unit, -0.22)
    foot(1, figure.x + wide * unit, figure.y + low * unit, 0.22)
  }

  function nudge(hard = 1) {
    figure.squash.speed += 7 * hard
    figure.height.speed -= 26 * hard
    figure.quarters++
  }

  return { during, rest, landing, leap, toLedge, go, foot, footNear, dangle, nudge }
}

export type Moves = ReturnType<typeof createMoves>

export function createBallGround(ledge: Ledge, ball: () => Point | undefined): Ground {
  let last = 0
  const middle = () => (last = ball()?.x ?? last)
  return {
    stance: 0.35,
    get left() {
      return middle() - 5
    },
    get right() {
      return middle() + 5
    },
    at: (x) => {
      const off = limit((x - middle()) / 6.5, 0.9)
      return ledge.base(middle()) - 6.5 - 6.5 * Math.cos(Math.asin(off))
    },
  }
}
