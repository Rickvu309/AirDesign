import { raisedHands, wavingHands } from "@/aira-body/hands"
import { clamp, hump, lerp } from "@/motion/motion"
import type { Holds } from "./holds"
import { stepTime } from "@/motion/springs"
import { atHome, type Act, type Moves, type TypedWord, type World } from "./stage-world"

const bricksWanted = 9

function shareBricks(words: readonly TypedWord[]) {
  const shares = words.map((word) => ({ word, bricks: 1 }))
  for (let spare = bricksWanted - words.length; spare > 0; spare--) {
    const widest = shares.toSorted((a, b) => b.word.width / b.bricks - a.word.width / a.bricks)[0]
    if (widest === undefined) break
    widest.bricks++
  }
  return shares
}

export function createActs(world: World, moves: Moves, holds: Holds) {
  const { figure, ledge, props, home, time, said, still } = world
  const { during, rest, landing, leap, toLedge, go, foot, footNear, nudge } = moves

  function* hello(): Act {
    still.hold = holds.ready
    if (home.hidden) {
      if (figure.ground !== home) yield* leap({ x: home.left, ground: home, up: 8 })
      return
    }
    if (figure.ground === home) yield* rest(0.5)
    else
      yield* leap({ x: home.left, ground: home, unit: atHome, up: 26, spin: 1, pose: "tuck", pull: 2500, coil: 0.14 })
    figure.quarters++
    yield* during(0.3, () => {
      Object.assign(figure.wish, { size: 1.22, headY: -0.6, hands: wavingHands(time.now) })
    })
    yield* during(0.9, () => {
      figure.wish.hands = wavingHands(time.now)
    })
  }

  function* follow(): Act {
    still.hold = holds.follow
    yield* toLedge(said.caret + 10)
    const spot = () => clamp(said.caret + 10, ledge.ground.left, ledge.ground.right)
    while (time.now - said.at < 0.7 || Math.abs(spot() - figure.x) > 3) {
      figure.goal = spot()
      figure.fastest = clamp(60 + Math.abs(figure.goal - figure.x) * 4, 60, 250)
      yield
    }
  }

  function* think(): Act {
    const { x: left } = ledge.place
    let { side } = still
    side = figure.x > left + 150 ? -1 : 1
    still.hold = holds.ready
    yield* toLedge(left + 150)
    for (let turn = 0; ; turn++) {
      still.hold = holds.ready
      still.side = side
      const reach = Math.max(34, 92 - turn * 14)
      yield* go(clamp(figure.x + side * reach, left + 34, props.pileX() - 48), turn === 0 ? 66 : 50, () => {
        Object.assign(figure.wish, { headY: 0.9, headX: side * 0.7, tilt: side * 0.1 })
      })
      still.hold = holds.think
      yield* during(0.55)
      if (turn % 3 === 1) yield* scratch(side)
      else {
        figure.quarters += side
        yield* during(0.4, () => {
          figure.wish.size = 1.12
        })
      }
      yield* rest(turn === 0 ? 0.35 : Math.min(2.4 + turn * 0.8, 10))
      side = figure.x > left + 190 ? -1 : figure.x < left + 90 ? 1 : side === 1 ? -1 : 1
    }
  }

  function* scratch(side: 1 | -1): Act {
    yield* during(0.8, (_, since) => {
      const rub = Math.sin(since * 38) * (since % 0.5 < 0.36 ? 1 : 0.2)
      const unit = figure.scale()
      Object.assign(figure.wish, { turn: 0, lean: -side * 0.2, tilt: side * (0.45 + rub * 0.1), grip: 32 })
      figure.wish.feet = [undefined, undefined]
      foot(
        side > 0 ? 1 : 0,
        figure.x + side * (3.9 + rub * 0.5) * unit,
        figure.y - (4.8 + rub * 1.3) * unit,
        -side * 0.95,
      )
    })
  }

  function* takeWords(words: readonly TypedWord[]): Act {
    still.hold = () => {
      Object.assign(figure.wish, { stance: 1.1, crouch: 0.08 })
      if (figure.flight === undefined && Math.abs(figure.speedX) < 30) figure.wish.hands = raisedHands(time.now)
    }
    const quick = said.requests > 1 ? 0.68 : 1
    const fromHome = figure.ground === home
    const { x: left } = ledge.place
    const spot = clamp(fromHome ? left + 222 : figure.x, left + 70, props.pileX() - 46)
    let waiting = words.length
    world.hideHint(waiting > 0)
    const near = shareBricks(words).toSorted((a, b) => Math.abs(a.word.x - spot) - Math.abs(b.word.x - spot))
    for (const [order, { word, bricks }] of near.entries()) {
      const flying = props.brick(word.x, word.y, 10, word)
      props.carry(flying, {
        wait: (fromHome ? 0.55 : 0.05) + order * 0.075 * quick,
        lasts: 0.4 * quick,
        up: 13,
        to: () => ({
          x: figure.head.x,
          y: figure.head.y - 2,
          width: 9,
          height: 5,
          round: 2,
          turn: (word.x - figure.head.x) * 0.002,
        }),
        then: () => {
          props.drop(flying)
          nudge(0.75)
          waiting--
          for (let index = 0; index < bricks; index++) {
            const long = clamp((word.width / bricks) * 0.3, 6, 17)
            props.toPile(props.brick(figure.head.x, figure.head.y - 2, long), {
              lasts: (0.3 + index * 0.05) * quick,
              up: 15 + index * 4,
              spin: 1,
            })
          }
        },
      })
    }
    yield* toLedge(spot)
    while (waiting > 0) {
      const inBox = props.bricks.some(({ word, y }) => word !== undefined && y > ledge.top() + 8)
      if (!inBox) world.hideHint(false)
      const next = props.bricks.find(({ word, carry }) => word !== undefined && (carry?.time ?? 0) > 0)
      figure.goal = spot
      figure.fastest = 420
      figure.wish.look = next ?? { x: spot - 40, y: ledge.top() }
      Object.assign(figure.wish, { turn: -0.3, size: 1.12, stance: 1.1, crouch: 0.12 })
      yield
    }
    world.hideHint(false)
    yield* during(0.28, () => {
      figure.wish.look = { x: props.pileX(), y: ledge.top() - 6 }
      figure.wish.size = 1.1
    })
  }

  function* glide(way: 1 | -1, end: number): Act {
    const lead = way > 0 ? 1 : 0
    const trailing = way > 0 ? 0 : 1
    let cut = true
    let wrote = 0
    let speed = 0
    for (let since = 0; Math.abs(end - figure.x) > 2 && since < 2.4; since += stepTime) {
      const unit = figure.scale()
      speed = lerp(speed, 38 + 14 * Math.sin(since * 7), stepTime * 8)
      figure.x += way * speed * stepTime
      figure.goal = figure.x
      figure.speedX = 0
      Object.assign(figure.wish, {
        turn: way * 0.45,
        lean: -way * 0.12,
        tilt: way * 0.3,
        headX: way * 0.9,
        headY: 0.5,
        crouch: 0.05,
        grip: 45,
      })
      footNear(lead, way * (7.6 + Math.cos(since * 30)), 3 + 1.9 * Math.sin(since * 30), way * 0.5)
      footNear(trailing, -way * 1.8, 1, -way * 0.3)
      if (since > 0.12 && since - wrote > 0.016) {
        wrote = since
        const toe = figure.feet[lead]
        props.write({ x: toe.x - way * unit, y: toe.y + unit - ledge.top() }, cut)
        cut = false
      }
      yield
    }
  }

  function* write(): Act {
    still.hold = holds.write
    yield* toLedge(ledge.place.x + 120)
    for (let turn = 0; ; turn++) {
      const way = figure.x < ledge.place.x + 200 ? 1 : -1
      yield* glide(way, clamp(figure.x + way * 74, ledge.place.x + 30, props.pileX() - 56))
      yield* rest(Math.min(3 + turn, 9))
    }
  }

  function* sit(): Act {
    still.hold = holds.ready
    yield* toLedge(ledge.place.x + 180)
    figure.goal = figure.x
    yield* during(0.12, () => {
      figure.wish.crouch = 0.45
    })
    still.hold = holds.sit
    yield* during(0.9, (part, since) => {
      const swing = Math.sin(since * 9) * (1 - part)
      const [left, right] = figure.wish.feet
      if (left !== undefined && right !== undefined) {
        const across = swing * 1.6 * figure.scale()
        foot(0, left.x - across, left.y, left.knee)
        foot(1, right.x - across, right.y, right.knee)
      }
      figure.wish.lean = swing * 0.08
    })
  }

  function* flip(): Act {
    yield* toLedge(ledge.place.x + 180)
    yield* leap({ x: figure.x, up: 16, spin: 1, pose: "tuck" })
    props.rays()
  }

  function* stopped(): Act {
    still.hold = holds.stopped
    yield* toLedge(ledge.place.x + 180)
    figure.goal = figure.x
    yield* during(0.35, () => {
      Object.assign(figure.wish, { crouch: 0.12, headY: 0.9 })
    })
  }

  function* failed(): Act {
    yield* toLedge(ledge.place.x + 220)
    yield* go(props.slide === undefined ? figure.x : props.slide.x + 42, 70, () => {
      Object.assign(figure.wish, { headY: 1, pale: 0.5 })
    })
    still.hold = holds.failed
    yield* during(0.6)
  }

  function* ask(): Act {
    yield* toLedge(said.caret + 22)
    still.hold = holds.ask
    yield* go(said.caret + 22, 230)
    for (let turn = 0; ; turn++) {
      yield* during(0.62, (_, since) => {
        const tap = Math.abs(Math.sin(since * 10))
        Object.assign(figure.wish, { grip: 40, size: 1.35 })
        footNear(0, -(5 + tap), -(3 - 4 * tap), 0.4)
      })
      yield* rest(Math.min(3.5 + turn * 1.5, 12))
    }
  }

  function* lost(): Act {
    yield* toLedge(ledge.place.x + 180)
    figure.goal = figure.x
    still.hold = holds.lost
    for (let turn = 0; ; turn++) {
      for (const side of turn % 2 === 0 ? [-1, 1] : [1, -1])
        yield* during(0.5, () => {
          Object.assign(figure.wish, { headX: side * 3, headY: -3.6, lean: side * 0.07, tilt: side * 0.3 })
        })
      yield* during(0.45, (part) => {
        Object.assign(figure.wish, { headY: -3 - 2.6 * hump(part), hollow: 1 - 0.65 * hump(part) })
      })
      yield* rest(Math.min(2.6 + turn, 10))
    }
  }

  function* poked(times: number, away: number): Act {
    yield* landing()
    const { ground } = figure
    const far = ground === home ? 0 : away * (times > 1 ? 26 : 12)
    yield* leap({
      x: figure.x + far,
      ground,
      unit: figure.unit,
      up: 8 + times * 5,
      coil: 0.03,
      pose: times > 1 ? "splay" : "tuck",
      spin: times > 2 ? away : 0,
    })
    if (times > 2)
      yield* during(0.45, (part, since) => {
        const dizzy = Math.sin(since * 52) * (1 - part)
        Object.assign(figure.wish, { tilt: dizzy * 0.8, lean: -dizzy * 0.15 })
      })
    else
      yield* during(0.35, () => {
        figure.wish.look = { x: figure.x - away * 30, y: figure.y }
        Object.assign(figure.wish, { lean: away * 0.12, tilt: -away * 0.45 })
      })
  }

  return { hello, follow, think, takeWords, write, sit, flip, stopped, failed, ask, lost, poked }
}
