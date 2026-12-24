import { clamp } from "@/motion/motion"
import { gravity } from "./figure"
import { pull, spring } from "@/motion/springs"

const inset = 20
const corner = 14
const waveLasts = 0.8

export type Front = {
  readonly element: HTMLElement
  readonly x: number
  readonly y: number
  readonly width: number
  readonly ring: number
}

const hardLanding = 330

export function createLedge(landedHard: (x: number) => void) {
  const height = spring()
  const dip = { ...spring(), x: 0 }
  const dropped = spring()
  const wave = { time: waveLasts, x: 0, size: 0 }
  const place = { x: 0, width: 0 }
  let front: Front | undefined
  let goal = 0

  function bend(x: number) {
    const { x: left, width } = place
    let depth = dip.at * Math.exp(-(((x - dip.x) / 17) ** 2))
    if (wave.time < waveLasts) {
      const off = (Math.abs(x - wave.x) - wave.time * 400) / 15
      depth -= wave.size * Math.exp(-wave.time * 3) * Math.exp(-(off ** 2))
    }
    return depth * clamp((x - left - corner) / 16) * clamp((left + width - corner - x) / 16)
  }

  const ground = {
    left: 0,
    right: 0,
    at: (x: number) => height.at + bend(x),
    press: (x: number, hit: number) => {
      dip.x = x
      dip.speed += Math.min(hit, 520) * 0.16
      if (hit > hardLanding) landedHard(x)
    },
  }

  const uncover = () => {
    if (front !== undefined) front.element.style.clipPath = ""
  }

  function settle() {
    height.at = goal
    height.speed = 0
    dropped.at = dropped.speed = 0
    uncover()
  }

  function moveTo(next: Front, still: boolean): number {
    if (front?.element !== next.element) uncover()
    front = next
    place.x = next.x
    place.width = next.width
    ground.left = next.x + inset
    ground.right = next.x + next.width - inset
    const fell = next.y - goal
    goal = next.y
    if (still) {
      settle()
      return 0
    }
    if (fell <= 0.5) return 0
    const above = height.at
    settle()
    dropped.at = Math.min(0, above - goal)
    return -dropped.at
  }

  function step(dt: number) {
    pull(dip, 0, 6.5, 0.32, dt)
    wave.time += dt
    if (Math.abs(height.at - goal) > 0.05 || Math.abs(height.speed) > 1) pull(height, goal, 3, 0.95, dt)
    else {
      height.at = goal
      height.speed = 0
    }
    if (dropped.at >= 0) return
    dropped.speed += gravity * dt
    dropped.at += dropped.speed * dt
    if (dropped.at <= 0) return
    dropped.at = dropped.speed > 90 ? -0.01 : 0
    dropped.speed *= -0.22
  }

  function draw(pen: CanvasRenderingContext2D, paper: string) {
    if (front === undefined) return
    const { element, ring } = front
    const top = height.at
    const rise = top - goal
    const risen = rise > 0.3
    element.style.clipPath = risen
      ? `inset(${(rise - ring).toFixed(1)}px -${String(ring)}px -12px -${String(ring)}px round ${String(corner)}px)`
      : ""
    if (!risen && Math.abs(dip.at) <= 0.08 && wave.time >= waveLasts) return
    const style = getComputedStyle(element)
    const left = place.x + 0.5
    const right = place.x + place.width - 0.5
    pen.lineCap = "butt"
    pen.lineWidth = 1
    pen.strokeStyle = ring > 0 ? style.getPropertyValue("--field-edge").trim() : style.borderTopColor
    if (!risen) {
      pen.fillStyle = paper
      pen.fillRect(left + corner, top - 0.5, right - left - corner * 2, 2.2)
    }
    pen.beginPath()
    if (risen) {
      pen.moveTo(left, top + corner)
      pen.arcTo(left, top + 0.5, left + corner, top + 0.5, corner - 0.5)
    } else pen.moveTo(left + corner - 1, top + 0.5)
    for (let x = left + corner; x <= right - corner; x += 4) pen.lineTo(x, ground.at(x) + 0.5)
    pen.lineTo(right - corner, top + 0.5)
    if (risen) pen.arcTo(right, top + 0.5, right, top + corner, corner - 0.5)
    pen.stroke()
  }

  return {
    ground,
    place,
    step,
    draw,
    moveTo,
    uncover,
    top: () => height.at,
    goal: () => goal,
    base: (x: number) => ground.at(x) + dropped.at,
    shake: (x: number, hard: number) => {
      dip.x = x
      dip.speed += hard
    },
    ripple: (x: number) => {
      wave.time = 0
      wave.x = x
      wave.size = 7
    },
    calm: () => dropped.at === 0 && wave.time >= waveLasts && height.at === goal && Math.abs(dip.speed) < 0.6,
  }
}

export type Ledge = ReturnType<typeof createLedge>
