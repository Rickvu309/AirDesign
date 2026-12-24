import { clamp, lerp } from "@/motion/motion"
import type { AiraBody, Costume } from "@/christmas/season"
import { limit, pull, spring, stepTime } from "@/aira/aira-figure"
import { inks } from "./christmas-inks-art"
import { createSnow } from "./snow"

const hatSize = 1.08
const hatRise = 0.26
const hatTilt = -0.2
const fold = { x: 0.34, y: -1.12 }
const tailLong = 5.4

function drawHat(pen: CanvasRenderingContext2D, { head }: AiraBody, swing: number) {
  const { tilt, radius } = head
  const tip = {
    x: fold.x + 0.78 * Math.cos(swing + 0.75),
    y: fold.y + 0.78 * Math.sin(swing + 0.75),
  }
  pen.save()
  pen.translate(head.x + radius * Math.sin(tilt), head.y - radius * Math.cos(tilt))
  pen.rotate(tilt + hatTilt)
  pen.scale(radius * hatSize, radius * hatSize)
  pen.translate(0, -hatRise)
  pen.lineJoin = pen.lineCap = "round"
  pen.fillStyle = inks.pink
  pen.beginPath()
  pen.moveTo(-0.76, 0.34)
  pen.bezierCurveTo(-0.66, -0.5, -0.3, -1.42, fold.x, fold.y - 0.2)
  pen.quadraticCurveTo(tip.x - 0.05, fold.y - 0.2, tip.x + 0.12, tip.y)
  pen.lineTo(tip.x - 0.16, tip.y + 0.06)
  pen.bezierCurveTo(fold.x + 0.34, fold.y + 0.5, 0.62, -0.3, 0.76, 0.34)
  pen.closePath()
  pen.fill()
  pen.strokeStyle = inks.rose
  pen.lineWidth = 0.12
  pen.beginPath()
  pen.moveTo(fold.x + 0.02, fold.y + 0.28)
  pen.quadraticCurveTo(fold.x + 0.3, fold.y + 0.36, lerp(fold.x, tip.x, 0.75), lerp(fold.y, tip.y, 0.75) + 0.16)
  pen.stroke()
  pen.fillStyle = inks.snow
  pen.strokeStyle = inks.edge
  pen.beginPath()
  pen.arc(tip.x, tip.y, 0.32, 0, Math.PI * 2)
  pen.fill()
  pen.stroke()
  pen.beginPath()
  pen.roundRect(-0.98, 0.1, 1.96, 0.52, 0.26)
  pen.fill()
  pen.stroke()
  pen.restore()
}

export function makeCostume(): Costume {
  const swing = spring()
  const tail = { across: spring(), down: spring(tailLong) }
  const snow = createSnow()
  let before: { readonly x: number; readonly y: number } | undefined

  function drawTail(pen: CanvasRenderingContext2D, { neck, unit }: AiraBody) {
    const from = { x: neck.x - unit * 0.9, y: neck.y }
    const end = { x: from.x + tail.across.at * unit, y: from.y + tail.down.at * unit }
    const bend = { x: lerp(from.x, end.x, 0.35), y: lerp(from.y, end.y, 0.75) }
    pen.lineCap = "butt"
    pen.lineWidth = 1.7 * unit
    pen.strokeStyle = inks.rose
    pen.beginPath()
    pen.moveTo(from.x, from.y)
    pen.quadraticCurveTo(bend.x, bend.y, end.x, end.y)
    pen.stroke()
    pen.strokeStyle = inks.snow
    pen.beginPath()
    pen.moveTo(lerp(bend.x, end.x, 0.42), lerp(bend.y, end.y, 0.42))
    pen.lineTo(lerp(bend.x, end.x, 0.68), lerp(bend.y, end.y, 0.68))
    pen.stroke()
  }

  function drawBand(pen: CanvasRenderingContext2D, { neck, unit }: AiraBody) {
    pen.save()
    pen.translate(neck.x, neck.y)
    pen.rotate(neck.lean)
    pen.scale(unit, unit)
    pen.fillStyle = inks.pink
    pen.beginPath()
    pen.roundRect(-2.5, -1.05, 5, 2.1, 1)
    pen.fill()
    pen.fillStyle = inks.snow
    pen.fillRect(-0.1, -1.05, 1, 2.1)
    pen.restore()
  }

  return {
    step: (lasts, body, ground) => {
      const { head, neck, unit, feet } = body
      const last = before ?? neck
      const speedX = (neck.x - last.x) / unit / Math.max(lasts, stepTime)
      const speedY = (neck.y - last.y) / unit / Math.max(lasts, stepTime)
      before = { x: neck.x, y: neck.y }
      const fling = limit(-speedX * 0.012 - speedY * 0.014, 1.5) - head.tilt * 0.3
      const across = limit(-speedX * 0.075, 5.2)
      const down = clamp(tailLong - Math.abs(across) * 0.55 - speedY * 0.05, -tailLong, tailLong + 1)
      const steps = Math.max(1, Math.round(lasts / stepTime))
      for (let step = 0; step < steps; step++) {
        const dt = lasts / steps
        pull(swing, fling, 2.6, 0.24, dt)
        pull(tail.across, across, 2.2, 0.32, dt)
        pull(tail.down, down, 2.6, 0.4, dt)
      }
      swing.at = limit(swing.at, 2.2)
      if (ground !== undefined) snow.step(lasts, ground, feet, unit)
    },
    draw: (pen, body) => {
      drawTail(pen, body)
      drawBand(pen, body)
      drawHat(pen, body, swing.at)
    },
    drawSnow: (pen, ground) => snow.draw(pen, ground),
    calm: () => [swing, tail.across, tail.down].every(({ speed }) => Math.abs(speed) < 0.04),
  }
}
