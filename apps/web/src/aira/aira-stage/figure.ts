import { createHands, type HandWishes } from "@/aira-body/hands"
import { starPath } from "@/aira-body/shape"
import type { AiraBody } from "@/christmas/season"
import { clamp, hump, lerp, mixInk, type Point } from "@/motion/motion"
import { easeOutCubic, fullTurn, limit, pull, quarterTurn, smooth, spring } from "@/motion/springs"

const leg = 11.41
const halfLeg = leg / 2
const stance = 7.5
const hipHalf = 2.6
const standing = 10.3
const neck = 4.6
export const gravity = 1500

export type Ground = {
  readonly left: number
  readonly right: number
  readonly stance?: number
  readonly at: (x: number) => number
  readonly press?: (x: number, hit: number) => void
}

export type FootTarget = Point & { readonly knee: number }
type LeapPose = "hop" | "splay" | "tuck"
export type Leap = {
  readonly x: number
  readonly ground: Ground
  readonly unit: number
  readonly up?: number
  readonly pose?: LeapPose
  readonly spin?: number
  readonly pull?: number
  readonly swoop?: boolean
}
type Flight = {
  time: number
  readonly lasts: number
  readonly pull: number
  readonly pose: LeapPose
  readonly spin: number
  readonly from: number
  readonly to: number
  readonly ground: Ground
  readonly swoop: boolean
}

const restingWish = () => ({
  crouch: 0,
  lean: 0,
  headX: 0,
  headY: 0,
  tilt: 0,
  size: 1,
  turn: undefined as number | undefined,
  sit: false,
  feet: [undefined, undefined] as [FootTarget | undefined, FootTarget | undefined],
  stance: 1,
  pale: 0,
  hollow: 0,
  grip: 26,
  look: undefined as Point | undefined,
  hands: undefined as HandWishes | undefined,
})

const newFoot = (side: -1 | 1) => ({
  side,
  x: 0,
  y: 0,
  up: false,
  part: 0,
  fromX: 0,
  fromY: 0,
  landX: 0,
  ownX: 0,
  ownY: standing,
})
type Foot = ReturnType<typeof newFoot>

const leapPoses: Record<LeapPose, (part: number, way: number) => readonly [Point, Point]> = {
  hop: (part, way) => {
    if (part < 0.25)
      return [
        { x: -way * 3 - 1.6, y: 10.6 },
        { x: -way * 1.6 + 1.6, y: 11 },
      ]
    if (part < 0.62)
      return [
        { x: -3 + way * 0.6, y: 6.4 },
        { x: 3 + way * 2, y: 5.4 },
      ]
    return [
      { x: -4.2 + way * 1.4, y: 9.6 },
      { x: 4.2 + way * 1.6, y: 9.4 },
    ]
  },
  splay: (part) => {
    const wide = part < 0.14 || part > 0.82 ? { x: 4, y: 10.4 } : { x: 9.4, y: 5.6 }
    return [{ x: -wide.x, y: wide.y }, wide]
  },
  tuck: (part) => {
    const tucked = part < 0.16 || part > 0.8 ? { x: 3.6, y: 10.4 } : { x: 4.6, y: 6.6 }
    return [{ x: -tucked.x, y: tucked.y }, tucked]
  },
}

type FigureInks = { readonly blue: string; readonly paper: string; readonly hands: string }

export function createFigure(start: Ground, startUnit: number) {
  const star = new Path2D(starPath)
  const hands = createHands()
  const it = {
    x: 0,
    y: 0,
    goal: 0,
    fastest: 130,
    backward: false,
    effort: 0,
    unit: startUnit,
    ground: start,
    flight: undefined as Flight | undefined,
    wish: restingWish(),
    head: { x: 0, y: 0, speedX: 0, speedY: 0 },
    feet: [newFoot(-1), newFoot(1)] as const,
    quarters: 0,
    height: spring(standing),
    squash: spring(),
    speedX: 0,
  }
  const scale = spring(startUnit)
  const floor = spring()
  const lean = spring()
  const turn = spring()
  const tilt = spring()
  const size = spring(1)
  const pale = spring()
  const hollow = spring()
  const twist = spring()
  const lookX = spring()
  const lookY = spring()
  let headAim: Point | undefined
  let speedY = 0
  let spin = 0
  let bob = 0
  let gait: { phase: number } | undefined

  const settling: readonly (readonly [ReturnType<typeof spring>, number])[] = [
    [it.height, 0.5],
    [it.squash, 0.02],
    [lean, 0.02],
    [tilt, 0.02],
    [size, 0.02],
    [twist, 0.02],
    [pale, 0.02],
    [hollow, 0.02],
    [turn, 0.02],
    [scale, 0.02],
    [lookX, 0.03],
    [lookY, 0.03],
  ]

  function stand() {
    const unit = it.unit
    const y = it.ground.at(it.x)
    scale.at = unit
    it.flight = undefined
    it.goal = it.x
    it.y = y - unit * (1 + standing)
    it.speedX = speedY = spin = 0
    gait = undefined
    headAim = undefined
    floor.at = y
    it.height.at = standing
    floor.speed = it.height.speed = scale.speed = 0
    it.head = { x: it.x, y: it.y - neck * unit, speedX: 0, speedY: 0 }
    hands.letGo()
    for (const foot of it.feet) {
      foot.up = false
      foot.x = it.x + foot.side * stance * unit
      foot.y = y - unit
    }
  }

  function shift(x: number, y: number) {
    hands.shift(x, y)
    it.x += x
    it.goal += x
    it.y += y
    floor.at += y
    it.head.x += x
    it.head.y += y
    if (headAim !== undefined) headAim = { x: headAim.x + x, y: headAim.y + y }
    for (const foot of it.feet) {
      foot.x += x
      foot.fromX += x
      foot.landX += x
      foot.y += y
      foot.fromY += y
    }
  }

  function stepFoot(foot: Foot, to: number, dt: number, other: Foot) {
    const { ground } = it
    const unit = scale.at
    if (foot.up) {
      foot.part = Math.min(1, foot.part + dt / 0.16)
      const eased = smooth(foot.part)
      foot.x = lerp(foot.fromX, to, eased)
      foot.y = lerp(foot.fromY, ground.at(to) - unit, eased) - hump(foot.part) * 1.7 * unit
      if (foot.part >= 1) {
        foot.up = false
        it.squash.speed += 0.6
      }
      return
    }
    foot.y = ground.at(foot.x) - unit
    if (Math.abs(foot.x - to) > 1.1 * unit && !other.up) {
      foot.up = true
      foot.part = 0
      foot.fromX = foot.x
      foot.fromY = foot.y
    }
  }

  function walk(dt: number, speed: number, way: number, running: number) {
    const { ground, feet } = it
    const unit = scale.at
    const pace = speed / unit
    const planted = lerp(0.62, 0.3, running)
    const stride = Math.min(3.2 + pace / 7.6, 14) * unit
    if (!gait) {
      const rear = feet[0].x * way < feet[1].x * way ? 0 : 1
      gait = { phase: (planted - rear * 0.5 + 1) % 1 }
    }
    const rate = (Math.max(speed, 26) / (2 * stride)) * (1 + it.effort * 0.75)
    gait.phase = (gait.phase + rate * dt) % 1
    for (const [index, foot] of feet.entries()) {
      const phase = (gait.phase + index * 0.5) % 1
      if (phase > planted) {
        if (!foot.up) {
          foot.up = true
          foot.fromX = foot.x
          foot.fromY = foot.y
        }
        const part = (phase - planted) / (1 - planted)
        const ahead = (it.speedX * ((1 - part) * (1 - planted) + planted * 0.5)) / rate
        foot.landX = clamp(it.x + ahead + foot.side * 0.7 * unit, ground.left - 9 * unit, ground.right + 9 * unit)
        const rise = Math.min(1.5 + pace / 26, 6) * unit * hump(part ** lerp(1, 0.72, running))
        foot.x = lerp(foot.fromX, foot.landX, smooth(part))
        foot.y = lerp(foot.fromY, ground.at(foot.landX) - unit, smooth(part)) - rise
        continue
      }
      if (foot.up) {
        foot.up = false
        foot.x = foot.landX
        it.squash.speed += 0.8 + running * 1.4
      }
      foot.y = ground.at(foot.x) - unit
    }
    bob = -Math.cos(fullTurn * 2 * (gait.phase - planted / 2)) * running * 1.4
  }

  function stayPut(dt: number, wide: number) {
    const { feet, wish } = it
    if (gait) {
      gait = undefined
      for (const foot of feet) {
        foot.fromX = foot.x
        foot.fromY = foot.y
        foot.part = 0
      }
    }
    bob = 0
    for (const [index, foot] of feet.entries()) {
      const target = wish.feet[index]
      if (!target) {
        stepFoot(foot, it.x + foot.side * wide, dt, feet[index === 0 ? 1 : 0])
        continue
      }
      const part = 1 - Math.exp(-dt * wish.grip)
      foot.x = lerp(foot.x, target.x, part)
      foot.y = lerp(foot.y, target.y, part)
      foot.up = true
      foot.part = 0
      foot.fromX = foot.x
      foot.fromY = foot.y
    }
  }

  function legRoom(narrow: number) {
    const { ground, wish } = it
    const unit = scale.at
    const apart = stance * (ground.stance ?? 1) * Math.min(1.2, wish.stance) - hipHalf
    const hip = hipHalf * lerp(1, 0.4, narrow)
    return it.feet
      .filter(({ up }) => !up)
      .reduce(
        (high, foot) => {
          const reach = (foot.x - it.x) / unit - foot.side * hip
          return Math.min(high, Math.sqrt(Math.max(12, leg * leg - reach * reach)))
        },
        lerp(Math.sqrt(leg * leg - apart * apart), leg * 0.985, narrow),
      )
  }

  function stepOnGround(dt: number) {
    const { ground, wish } = it
    const unit = scale.at
    const away = clamp(it.goal, ground.left, ground.right) - it.x
    const wanted = Math.abs(away) < 1 || wish.sit ? 0 : limit(away * 8, it.fastest)
    it.speedX += limit((wanted - it.speedX) * 15, 2200) * dt
    it.x += it.speedX * dt
    const speed = Math.abs(it.speedX)
    const pace = speed / unit
    const way = Math.sign(it.speedX) || 1
    const running = clamp((pace - 38) / 80)
    const moving = !wish.sit && (speed > 9 || Math.abs(away) > 3)
    const facing = moving ? (it.backward ? -way : way) * clamp(0.5 + pace / 45) : lookX.at * 0.4
    pull(turn, wish.turn ?? facing, 5, 0.75, dt)
    const narrow = Math.abs(turn.at)
    if (moving) walk(dt, speed, way, running)
    else stayPut(dt, wish.stance * (ground.stance ?? 1) * lerp(1, 0.72, narrow) * stance * unit)
    pull(floor, ground.at(it.x), 14, 0.9, dt)
    const high = wish.sit ? 0.2 : legRoom(narrow) * (1 - wish.crouch)
    pull(it.height, high, gait ? 8 : 6, gait ? 0.7 : wish.sit ? 0.75 : 0.42, dt)
    if (it.height.at < 1.9 && !wish.sit && it.height.speed < 0) {
      it.height.at = Math.max(it.height.at, 1.2)
      it.height.speed *= 0.6
    }
    it.y = floor.at - unit * (1 + it.height.at + bob)
    const drive = clamp(pace / 420, 0, 0.36) * way + limit((wanted - it.speedX) / 900, 0.22)
    pull(lean, wish.lean + drive + it.effort * 0.2 * (moving ? way : 0), 4.6, 0.55, dt)
  }

  function land({ ground, to }: Flight) {
    const unit = scale.at
    const hit = Math.max(speedY, 0)
    it.x = to
    lean.at += spin - fullTurn * Math.round(spin / fullTurn)
    it.flight = undefined
    it.ground = ground
    spin = 0
    floor.at = ground.at(it.x)
    floor.speed = 0
    it.height.at = clamp((floor.at - it.y) / unit - 1, 3, leg)
    it.height.speed = -Math.min((hit / unit) * 0.95, 270)
    it.goal = clamp(it.x + it.speedX * 0.04, ground.left, ground.right)
    it.speedX *= 0.25
    for (const foot of it.feet) {
      foot.up = false
      foot.x = it.x + foot.side * stance * unit * (ground.stance ?? 1) * 0.95
      foot.y = ground.at(foot.x) - unit
    }
    ground.press?.(it.x, hit)
    it.squash.speed += Math.min(hit, 900) * 0.012
  }

  function stepInAir(flight: Flight, dt: number) {
    const unit = scale.at
    flight.time += dt
    const part = Math.min(1, flight.time / flight.lasts)
    speedY += flight.pull * dt
    it.x = flight.swoop ? lerp(flight.from, flight.to, easeOutCubic(part)) : it.x + it.speedX * dt
    it.y += speedY * dt
    if (part < 1) spin += flight.spin * dt
    else {
      it.x = flight.to
      it.speedX = 0
    }
    if (speedY > 0 && part > 0.7 && it.y >= flight.ground.at(flight.to) - unit * (1 + standing * 0.93)) {
      land(flight)
      return
    }
    const way = Math.abs(it.speedX) > 30 ? Math.sign(it.speedX) : 0
    const angle = spin + lean.at
    const pose = leapPoses[flight.pose](part, way)
    const reach = 1 - Math.exp(-dt * 20)
    for (const [index, foot] of it.feet.entries()) {
      const aim = pose[index === 0 ? 0 : 1]
      foot.ownX = lerp(foot.ownX, aim.x, reach)
      foot.ownY = lerp(foot.ownY, aim.y, reach)
      foot.x = it.x + (foot.ownX * Math.cos(angle) - foot.ownY * Math.sin(angle)) * unit
      foot.y = it.y + (foot.ownX * Math.sin(angle) + foot.ownY * Math.cos(angle)) * unit
      foot.up = true
    }
    pull(turn, it.wish.turn ?? (flight.pose === "hop" ? limit(it.speedX / 120, 0.85) : 0), 5, 0.8, dt)
    const drift = flight.spin === 0 ? limit(it.speedX / 900, 0.3) * Math.sign(-speedY || 1) : 0
    pull(lean, it.wish.lean + drift, 3.6, 0.6, dt)
  }

  function takeOff(flight: Flight) {
    const unit = scale.at
    for (const foot of it.feet) {
      const x = (foot.x - it.x) / unit
      const y = (foot.y - it.y) / unit
      foot.ownX = x * Math.cos(-lean.at) - y * Math.sin(-lean.at)
      foot.ownY = x * Math.sin(-lean.at) + y * Math.cos(-lean.at)
    }
    gait = undefined
    it.flight = flight
  }

  function leap({
    x,
    ground,
    unit,
    up = 10,
    pose = "hop",
    spin: turns = 0,
    pull: heavy = gravity,
    swoop = false,
  }: Leap) {
    const to = clamp(x, ground.left, ground.right)
    const end = ground.at(to) - unit * (1 + standing * 0.93)
    const top = Math.min(it.y, end) - up
    const jump = Math.sqrt(2 * heavy * (it.y - top))
    const lasts = jump / heavy + Math.sqrt((2 * (end - top)) / heavy)
    it.unit = unit
    it.ground.press?.(it.x, 130)
    takeOff({
      time: 0,
      lasts,
      pull: heavy,
      pose,
      spin: (turns * fullTurn) / lasts,
      from: it.x,
      to,
      ground,
      swoop,
    })
    speedY = -jump
    it.speedX = (to - it.x) / lasts
    it.squash.speed -= 5
  }

  function fall(ground: Ground, distance: number) {
    const to = clamp(it.x, ground.left, ground.right)
    takeOff({
      time: 0,
      lasts: Math.max(0.05, Math.sqrt((2 * distance) / gravity)),
      pull: gravity,
      pose: "hop",
      spin: 0,
      from: it.x,
      to,
      ground,
      swoop: false,
    })
    speedY = 0
    it.speedX = 0
  }

  function stepHead(dt: number) {
    const { wish, head } = it
    const unit = scale.at
    const angle = spin + lean.at
    const toX = wish.look ? wish.look.x - head.x : 0
    const toY = wish.look ? wish.look.y - head.y : 0
    const far = Math.hypot(toX, toY) || 1
    const interest = Math.min(1, far / 24)
    pull(lookX, (toX / far) * interest, 3.4, 0.7, dt)
    pull(lookY, (toY / far) * interest, 3.4, 0.7, dt)
    const ownX = (wish.headX + lookX.at * 1.6 + turn.at * 0.8) * unit
    const ownY = (-neck + wish.headY + lookY.at * 1.2) * unit
    const aim = {
      x: it.x + ownX * Math.cos(angle) - ownY * Math.sin(angle),
      y: it.y + ownX * Math.sin(angle) + ownY * Math.cos(angle),
    }
    const speedX = (aim.x - (headAim?.x ?? aim.x)) / dt
    const riseY = (aim.y - (headAim?.y ?? aim.y)) / dt
    headAim = aim
    const rate = (it.flight ? 11 : 7.6) * fullTurn
    head.speedX += ((aim.x - head.x) * rate * rate + (speedX * 0.82 - head.speedX) * 0.92 * rate) * dt
    head.speedY += ((aim.y - head.y) * rate * rate + (riseY * 0.92 - head.speedY) * 0.92 * rate) * dt
    head.x += head.speedX * dt
    head.y += head.speedY * dt
    const off = Math.hypot(head.x - aim.x, head.y - aim.y)
    const longest = 2.4 * unit
    if (off > longest) {
      head.x = aim.x + ((head.x - aim.x) / off) * longest
      head.y = aim.y + ((head.y - aim.y) / off) * longest
      head.speedX = lerp(head.speedX, speedX, 0.3)
      head.speedY = lerp(head.speedY, riseY, 0.3)
    }
    const drag = limit((head.x - aim.x) / unit, 2) * 0.09
    pull(tilt, lean.at + wish.tilt + lookX.at * 0.26 + drag, 4.2, 0.4, dt)
  }

  const bearer = () => ({
    x: it.x,
    y: it.y,
    unit: scale.at,
    spin: spin + lean.at * 0.7,
    turn: turn.at,
    speed: it.speedX,
    inAir: it.flight !== undefined,
    star: it.head,
    feet: it.feet,
  })

  function step(dt: number) {
    pull(scale, it.unit, 3.4, 0.85, dt)
    if (it.flight) stepInAir(it.flight, dt)
    else stepOnGround(dt)
    stepHead(dt)
    hands.step(dt, bearer(), it.wish.hands)
    pull(size, it.wish.size, 5, 0.42, dt)
    pull(it.squash, 0, 5.4, 0.3, dt)
    it.squash.at = clamp(it.squash.at, -0.32, 0.38)
    pull(pale, it.wish.pale, 1.6, 1, dt)
    pull(hollow, it.wish.hollow, 2.4, 1, dt)
    pull(twist, it.quarters * quarterTurn, 3.6, 0.55, dt)
  }

  function drawLeg(pen: CanvasRenderingContext2D, index: 0 | 1, ink: string) {
    const foot = it.feet[index]
    const unit = scale.at
    const angle = spin + lean.at * 0.7
    const narrow = Math.min(1, Math.abs(turn.at))
    const half = hipHalf * lerp(1, 0.4, narrow) * unit * foot.side
    const hip = { x: it.x + half * Math.cos(angle), y: it.y + half * Math.sin(angle) }
    const length = Math.hypot(foot.x - hip.x, foot.y - hip.y) || 1
    const longest = leg * unit * 1.04
    const kept = Math.min(1, longest / length)
    const dx = (foot.x - hip.x) * kept
    const dy = (foot.y - hip.y) * kept
    const reach = length * kept
    const slack = clamp((1 - reach / (leg * unit)) / 0.045)
    const bend = Math.sqrt(Math.max(0, (halfLeg * unit) ** 2 - (reach * reach) / 4)) * slack
    const free = it.wish.sit ? foot.side * 0.22 : lerp(foot.side * 0.85, Math.sign(turn.at), narrow)
    const way = (it.wish.feet[index]?.knee ?? free) * bend
    const knee = { x: hip.x + dx / 2 + (dy / reach) * way, y: hip.y + dy / 2 - (dx / reach) * way }
    const end = { x: hip.x + dx, y: hip.y + dy }
    pen.strokeStyle = ink
    pen.lineWidth = 2 * unit
    pen.beginPath()
    pen.moveTo(hip.x, hip.y)
    pen.lineTo(lerp(hip.x, knee.x, 0.5), lerp(hip.y, knee.y, 0.5))
    pen.quadraticCurveTo(knee.x, knee.y, lerp(knee.x, end.x, 0.5), lerp(knee.y, end.y, 0.5))
    pen.lineTo(end.x, end.y)
    pen.stroke()
  }

  function draw(pen: CanvasRenderingContext2D, { blue, paper, hands: pink }: FigureInks) {
    const dim = clamp(pale.at) * 0.45
    const back = turn.at >= 0 ? 0 : 1
    const narrow = Math.min(1, Math.abs(turn.at))
    pen.lineCap = pen.lineJoin = "round"
    const mitts = mixInk(pink, paper, dim)
    hands.drawBehind(pen, bearer(), mitts)
    drawLeg(pen, back, mixInk(blue, paper, dim + narrow * 0.34))
    drawLeg(pen, back === 0 ? 1 : 0, mixInk(blue, paper, dim))
    const tone = mixInk(blue, paper, dim * 1.1)
    const empty = clamp(hollow.at)
    const grown = Math.max(0.01, size.at * scale.at)
    pen.save()
    pen.translate(it.head.x, it.head.y)
    pen.rotate(spin + tilt.at + twist.at)
    pen.scale(grown * (1 + it.squash.at) * (1 - 0.16 * Math.min(1, Math.abs(lookX.at))), grown * (1 - it.squash.at))
    if (empty > 0.02) {
      pen.fillStyle = paper
      pen.fill(star)
      pen.strokeStyle = tone
      pen.lineWidth = 0.95
      pen.lineJoin = "miter"
      pen.globalAlpha = empty
      pen.stroke(star)
      pen.globalAlpha = 1 - empty
    }
    pen.fillStyle = tone
    pen.fill(star)
    pen.restore()
    hands.drawInFront(pen, bearer(), mitts)
  }

  const calm = () =>
    !it.flight &&
    hands.calm() &&
    settling.every(([each, slow]) => Math.abs(each.speed) < slow) &&
    Math.abs(it.speedX) + Math.hypot(it.head.speedX, it.head.speedY) < 1.2 &&
    it.feet.every((foot, index) => {
      const target = it.wish.feet[index]
      return target ? Math.hypot(target.x - foot.x, target.y - foot.y) < 0.3 : !foot.up
    })

  function body(): AiraBody {
    const unit = scale.at
    const leant = spin + lean.at
    const up = 0.6 * unit
    return {
      unit,
      head: { x: it.head.x, y: it.head.y, tilt: spin + tilt.at, radius: 4 * size.at * unit },
      neck: { x: it.x + up * Math.sin(leant), y: it.y - up * Math.cos(leant), lean: leant },
      feet: [
        { x: it.feet[0].x, y: it.feet[0].y },
        { x: it.feet[1].x, y: it.feet[1].y },
      ],
    }
  }

  return Object.assign(it, {
    body,
    stand,
    shift,
    step,
    leap,
    fall,
    draw,
    calm,
    scale: () => scale.at,
    wishAgain: () => {
      it.wish = restingWish()
    },
  })
}

export type Figure = ReturnType<typeof createFigure>
