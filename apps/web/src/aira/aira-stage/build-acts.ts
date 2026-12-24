import { raisedHands } from "@/aira-body/hands"
import { clamp, lerp, type Point } from "@/motion/motion"
import type { Ground } from "./figure"
import type { Holds } from "./holds"
import type { Brick, Slide } from "./props"
import type { Method } from "./slide-art"
import { easeOutCubic, smooth, stepTime } from "@/motion/springs"
import { createBallGround, onLedge, type Act, type Moves, type World } from "./stage-world"

export function createBuildActs(world: World, moves: Moves, holds: Holds) {
  const { figure, ledge, props, time, still } = world
  const { during, rest, landing, leap, go, foot, footNear, nudge } = moves
  const ballTop = createBallGround(ledge, () => props.ball)
  let stoodOn: Slide | undefined

  const slideTop: Ground = {
    stance: 0.6,
    get left() {
      return (stoodOn?.x ?? figure.x) - 13
    },
    get right() {
      return (stoodOn?.x ?? figure.x) + 13
    },
    at: (x) => {
      const slide = stoodOn
      if (slide === undefined || props.slide !== slide) return ledge.ground.at(x)
      const top = ledge.base(slide.x) + slide.down.at - (25 - slide.squash.at) - slide.lift
      return top + (x - slide.x) * Math.sin(slide.turn.at)
    },
    press: (x, hit) => {
      if (stoodOn === undefined) return
      stoodOn.squash.speed += hit * 0.14
      stoodOn.turn.speed += (x - stoodOn.x) * 0.03
    },
  }

  const watch = (brick: Point) => {
    figure.wish.look = { x: brick.x, y: brick.y }
  }

  function* arrive(brick: Brick): Act {
    while (brick.carry !== undefined) {
      watch(brick)
      yield
    }
  }

  const methods: Record<Method, (slide: Slide, index: number) => Act> = {
    *head(slide, index) {
      const brick = props.take(figure.head, index)
      props.carry(brick, {
        to: () => ({ x: figure.head.x + 1, y: figure.head.y - 7, width: 12, height: 4, round: 1 }),
        lasts: 0.27,
        up: 13,
        spin: -1,
      })
      yield* during(0.2, (part) => {
        watch(brick)
        figure.wish.crouch = 0.3 * smooth(part)
        figure.wish.lean = 0.1
      })
      yield* arrive(brick)
      nudge()
      figure.height.speed += 60
      figure.head.speedX -= 90
      props.toSlide(slide, brick, index, { lasts: 0.27, up: 10, spin: -1 })
      yield* during(0.2, () => {
        watch(brick)
        figure.wish.lean = -0.16
      })
    },
    *boot(slide, index) {
      const brick = props.take(figure.head, index)
      const x = slide.x + 34
      const reach = () => clamp(x + 11, figure.ground.left, figure.ground.right)
      figure.fastest = 260
      figure.goal = reach()
      props.carry(brick, {
        to: () => ({ x, y: ledge.base(x) - 3, width: 9, height: 5, round: 1.5 }),
        lasts: 0.17,
        up: 10,
        spin: -1,
      })
      while (brick.carry !== undefined || Math.abs(figure.goal - figure.x) > 5) {
        figure.goal = reach()
        watch(brick)
        yield
      }
      figure.goal = figure.x
      yield* during(0.06, () => {
        Object.assign(figure.wish, { lean: 0.12, grip: 50 })
        footNear(0, 2, 3.4, 0.5)
      })
      props.toSlide(slide, brick, index, { lasts: 0.17, up: 3 })
      yield* during(0.09, () => {
        Object.assign(figure.wish, { lean: -0.14, grip: 55 })
        footNear(0, -10.4, 3, 0.2)
      })
    },
    *push(slide, index) {
      const brick = props.take(figure.head, index)
      const from = props.pileX() - 58
      const to = slide.x + 37
      props.carry(brick, {
        to: () => ({ x: from, y: ledge.base(from) - 7, width: 30, height: 14, round: 2.5 }),
        up: 14,
        then: () => ledge.shake(from, 26),
      })
      yield* go(from + 25, 300, () => watch(brick))
      yield* arrive(brick)
      yield* during(0.14, () => {
        Object.assign(figure.wish, { lean: 0.2, crouch: 0.12 })
      })
      figure.squash.speed += 5
      figure.effort = 1
      figure.fastest = 90
      const began = time.now
      let speed = 0
      while (brick.x > to) {
        const heave = Math.max(0, Math.sin((time.now - began) * 13))
        speed = lerp(speed, 26 + 62 * heave, stepTime * 9)
        brick.x -= speed * stepTime
        brick.y = ledge.base(brick.x) - brick.height / 2
        brick.turn = -0.05 * heave
        figure.goal = brick.x + 23.5
        Object.assign(figure.wish, { lean: -0.5, headX: -1.4, headY: 1.6, crouch: 0.2, turn: -1, size: 0.94 })
        const palm = { x: brick.x + brick.width / 2 + 2, y: brick.y }
        figure.wish.hands = [
          { holds: { x: palm.x, y: palm.y - 4 }, angle: Math.PI, open: 0.6 },
          { holds: { x: palm.x, y: palm.y + 3 }, angle: Math.PI, open: 0.6 },
        ]
        yield
      }
      figure.effort = 0
      figure.speedX = -60
      props.toSlide(slide, brick, index, { lasts: 0.2, up: 9 })
      yield* during(0.3, (part) => {
        Object.assign(figure.wish, { lean: -0.35 * (1 - part), size: 1.1 })
      })
    },
    *ball(slide, index) {
      const ball = props.take(figure.head, index)
      const from = props.pileX() - 44
      const to = slide.x + 31
      props.ball = ball
      props.carry(ball, {
        to: () => ({ x: from, y: ledge.base(from) - 6.5, width: 13, height: 13, round: 6.5 }),
        up: 12,
        spin: -1,
      })
      yield* go(from + 17, 260, () => watch(ball))
      yield* arrive(ball)
      yield* leap({ x: ball.x, ground: ballTop, up: 9, coil: 0.08 })
      let speed = 0
      let steps = 0
      while (ball.x > to) {
        speed = lerp(speed, 46, stepTime * 5)
        ball.x -= speed * stepTime
        ball.y = ledge.base(ball.x) - 6.5
        ball.turn -= (speed * stepTime) / 6.5
        steps += (speed * stepTime) / 4.2
        const sway = Math.sin(time.now * 8)
        figure.x = figure.goal = ball.x + sway * 1.1
        figure.speedX = 0
        Object.assign(figure.wish, {
          turn: -0.75,
          lean: Math.sin(time.now * 8 + 1) * 0.13,
          tilt: -sway * 0.25,
          grip: 60,
          crouch: 0.1,
        })
        for (const side of [0, 1] as const) {
          const phase = steps + side * Math.PI
          const x = figure.x + Math.cos(phase) * 3.1 * figure.scale()
          foot(side, x, ballTop.at(x) - figure.scale() * (1 + 2.6 * Math.max(0, -Math.sin(phase))), -0.8)
        }
        yield
      }
      yield* leap({ x: ball.x + 30, up: 11, coil: 0.03, pose: "splay" })
      props.ball = undefined
      props.toSlide(slide, ball, index, { lasts: 0.22, up: 9 })
      yield* during(0.12, () => watch(ball))
    },
  }

  function* tend(): Act {
    still.hold = holds.tend
    yield* moves.toLedge(ledge.place.x + ledge.place.width * 0.7)
    for (let turn = 1; props.slide !== undefined; turn++) {
      const { slide } = props
      yield* rest(Math.min(1.2 + turn * 0.9, 9))
      yield* go(slide.x + 32, 70)
      yield* during(0.2, () => {
        figure.wish.lean = -0.2
        footNear(0, -7, 5, 0.6)
      })
      slide.lean = -slide.lean
      slide.turn.speed += 1.4
      const laid = slide.parts[turn % slide.parts.length]
      if (laid?.on === true) laid.grown.speed += 5
      yield* during(0.25, () => {
        figure.wish.tilt = turn % 2 === 1 ? 0.4 : -0.4
      })
      figure.backward = true
      yield* go(slide.x + 46, 60)
      figure.backward = false
    }
  }

  function* build(slide: Slide): Act {
    still.hold = holds.tend
    yield* moves.toLedge(props.pileX() - 40)
    yield* go(props.pileX() - 40, 330)
    yield* leap({ x: figure.x, up: 7, pose: "tuck", coil: 0.07 })
    slide.sinking = false
    yield* during(0.12)
    for (const [index, laid] of slide.parts.entries()) if (!laid.on) yield* methods[laid.part.method](slide, index)
    if (slide.art === 0) {
      stoodOn = slide
      yield* leap({ x: slide.x + 6, ground: slideTop, up: 9, coil: 0.08 })
      yield* during(0.08)
      yield* leap({ x: slide.x - 7, ground: slideTop, up: 7, pose: "tuck", coil: 0.06 })
      slide.lean = -0.06
      yield* leap({ x: slide.x + 46, up: 10, coil: 0.08 })
    } else {
      slide.lean = slide.art === 1 ? -0.075 : 0.07
      yield* go(slide.x + 44, 120)
    }
    yield* tend()
  }

  function* check(slide: Slide): Act {
    still.hold = holds.check
    yield* moves.toLedge(slide.x + 60)
    figure.backward = figure.x < slide.x + 58
    yield* go(slide.x + 60, 170)
    figure.backward = false
    const eye = (side: number) => () => {
      figure.wish.look = { x: slide.x, y: ledge.top() - 14 }
      Object.assign(figure.wish, {
        turn: -0.6,
        lean: 0.14 - side * 0.1,
        tilt: side * 0.6,
        headX: -1 - side,
        headY: side * 0.6,
        size: 1.15,
      })
    }
    yield* during(0.3, eye(-1))
    yield* during(0.3, eye(1))
    yield* go(slide.x + 33, 210)
    yield* during(0.07, () => {
      Object.assign(figure.wish, { lean: 0.1, grip: 40 })
      footNear(0, 0, 4, 0.5)
    })
    slide.lean = 0
    slide.turn.speed -= Math.sign(slide.turn.at) * 1.2
    slide.squash.speed += 20
    yield* during(0.1, () => {
      Object.assign(figure.wish, { lean: -0.12, grip: 50 })
      footNear(0, -9.6, 5, 0.2)
    })
    for (let turn = 0; ; turn++) {
      yield* during(0.4, eye(0))
      yield* rest(Math.min(3 + turn, 9))
      yield* during(0.5, eye(-1))
      yield* during(0.5, eye(1))
    }
  }

  function* volley(slide: Slide, away: () => void): Act {
    yield* during(0.1, () => {
      Object.assign(figure.wish, { crouch: 0.4, lean: 0.1 })
    })
    figure.leap({ x: slide.x + 30, ground: ledge.ground, unit: onLedge, up: 19, spin: -1, pose: "splay" })
    while (figure.flight !== undefined && figure.flight.time < figure.flight.lasts * 0.5) {
      slide.lift = 26 * easeOutCubic(figure.flight.time / (figure.flight.lasts * 0.5))
      slide.turn.at = slide.turn.speed = 0
      yield
    }
    figure.squash.speed += 6
    props.rays()
    away()
    yield* landing()
  }

  function* kick(away: () => void): Act {
    yield* during(0.13, (part) => {
      Object.assign(figure.wish, { lean: 0.22, headX: 0.8, turn: -0.8, grip: 34 })
      footNear(1, 8.5, 1 + 5 * part, 0.8)
    })
    yield* during(0.065, () => {
      Object.assign(figure.wish, { lean: -0.05, turn: -0.8, grip: 80 })
      footNear(1, -6, 2.4, 0.3)
    })
    away()
    figure.ground.press?.(figure.x, 160)
    figure.squash.speed -= 4
    yield* during(0.16, () => {
      const unit = figure.scale()
      Object.assign(figure.wish, { lean: 0.3, turn: -0.8, grip: 40, crouch: -0.02 })
      foot(1, figure.x - 10 * unit, figure.y + 1.5 * unit, 0.2)
    })
  }

  function* send(slide: Slide, last: boolean): Act {
    still.hold = holds.ready
    const away = () => {
      if (props.slide !== slide) return
      props.throwSlide(
        () => world.landing(slide.row),
        () => world.landed(slide.row),
      )
    }
    yield* moves.toLedge(slide.x + 33)
    if (Math.abs(slide.x + 33 - figure.x) > 4) yield* go(slide.x + 33, 520)
    figure.goal = figure.x
    slide.lean = 0
    yield* last ? volley(slide, away) : kick(away)
    while (props.thrown[0] !== undefined) {
      figure.wish.look = props.thrown[0]
      Object.assign(figure.wish, { headY: -0.6, lean: 0.06 })
      yield
    }
    figure.quarters++
    yield* leap({ x: figure.x, up: 5, pose: "tuck", coil: 0.05 })
    yield* during(0.6, () => {
      Object.assign(figure.wish, { size: 1.12, hands: raisedHands(time.now) })
    })
  }

  function* celebrate(arts: readonly number[]): Act {
    const quick = world.said.requests > 1 ? 0.8 : 1
    const middle = ledge.place.x + ledge.place.width / 2
    still.hold = holds.ready
    if (figure.ground === world.home) yield* moves.toLedge(middle)
    const cards = props.openFan(arts, middle)
    for (const [index, card] of cards.entries())
      props.carry(card, {
        wait: 0.12 + index * 0.06 * quick,
        lasts: 0.36 * quick,
        up: 24,
        spin: Math.sign(card.off),
        to: () => ({ x: middle + card.off * 31, y: ledge.top() + Math.abs(card.off) * 3, turn: card.off * 0.15 }),
      })
    const top = cards[Math.round((cards.length - 1) / 2)]
    const deck: Ground = {
      left: middle - 8,
      right: middle + 8,
      stance: 0.6,
      at: () => (top === undefined || top.carry !== undefined ? ledge.top() : Math.min(ledge.top(), top.y)) - 21.5,
      press: () => {
        for (const card of cards) {
          if (card.carry !== undefined) continue
          const { x, y, turn } = card
          card.y += 3
          props.carry(card, { to: () => ({ x, y, turn }), lasts: 0.16, up: 0 })
        }
      },
    }
    yield* landing()
    yield* during(0.05, () => {
      figure.wish.crouch = 0.4
    })
    const spin = middle < figure.x ? -1 : 1
    figure.leap({ x: middle, ground: deck, unit: onLedge, up: 18, spin, pose: "tuck", pull: 900 / quick })
    yield* landing()
    props.rays()
    figure.quarters += 2
    ledge.ripple(middle)
    yield* during(0.8 * quick, () => {
      Object.assign(figure.wish, { size: 1.4, stance: 1.12, headY: -0.8, hands: raisedHands(time.now) })
    })
    for (const card of cards)
      props.carry(card, {
        to: () => ({ x: middle, y: ledge.top() + 25, turn: 0 }),
        lasts: 0.24,
        up: 0,
        heavy: true,
        then: () => {
          props.fan = undefined
        },
      })
    figure.leap({ x: middle + 4, ground: ledge.ground, unit: onLedge, up: 9, pose: "splay" })
    yield* landing()
  }

  function offTheSlide() {
    const stranded =
      (figure.ground === slideTop && props.slide !== stoodOn) || (figure.ground === ballTop && props.ball === undefined)
    if (!stranded) return
    if (figure.flight !== undefined) return
    figure.leap({ x: figure.x + 14, ground: ledge.ground, unit: onLedge, up: 5 })
  }

  return { build, tend, check, send, celebrate, offTheSlide }
}
