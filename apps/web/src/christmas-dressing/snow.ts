import type { SnowyGround } from "@/christmas/season"
import { approach } from "@/aira/aira-figure"
import { clamp, type Point } from "@/motion/motion"
import { inks } from "./christmas-inks-art"

const cell = 2
const soft = 14
const trodden = 0.32
const deepest = 5.2
const fills = 0.035

const lump = (x: number) => 0.74 + 0.16 * Math.sin(x * 0.061 + 1) + 0.1 * Math.sin(x * 0.143)

export function createSnow() {
  let depths: number[] = []

  const fresh = (index: number) => {
    const x = index * cell
    const edge = Math.min(x, (depths.length - 1) * cell - x)
    return deepest * lump(x) * Math.sin((clamp(edge / soft) * Math.PI) / 2)
  }

  function fit({ left, right }: SnowyGround) {
    const count = Math.max(2, Math.floor((right - left) / cell) + 1)
    if (count === depths.length) return
    depths = Array.from({ length: count }, () => 0)
    depths = depths.map((_, index) => fresh(index))
  }

  function press(x: number, wide: number, to: number) {
    const from = Math.max(0, Math.ceil((x - wide) / cell))
    const until = Math.min(depths.length - 1, Math.floor((x + wide) / cell))
    for (let index = from; index <= until; index++) {
      const off = Math.abs(index * cell - x) / wide
      depths[index] = Math.min(depths[index] ?? 0, fresh(index) * (to + (1 - to) * off ** 4))
    }
  }

  return {
    step: (dt: number, ground: SnowyGround, feet: readonly Point[], unit: number) => {
      fit(ground)
      depths = depths.map((depth, index) => approach(depth, fresh(index), fills, dt))
      for (const { x, y } of feet)
        if (y + unit * 1.35 > ground.at(x) && y < ground.at(x) + unit * 2) press(x - ground.left, unit * 2.7, trodden)
    },
    track: (from: number, to: number) => press((from + to) / 2, (to - from) / 2, 0.55),
    draw: (pen: CanvasRenderingContext2D, ground: SnowyGround) => {
      fit(ground)
      const line = () => {
        for (const [index, depth] of depths.entries()) {
          const x = ground.left + index * cell
          pen.lineTo(x, ground.at(x) + 1 - depth)
        }
      }
      const end = ground.left + (depths.length - 1) * cell
      pen.fillStyle = inks.snow
      pen.beginPath()
      pen.moveTo(ground.left, ground.at(ground.left) + 1.4)
      line()
      pen.lineTo(end, ground.at(end) + 1.4)
      pen.fill()
      pen.lineWidth = 1
      pen.lineJoin = pen.lineCap = "round"
      pen.strokeStyle = inks.edge
      pen.beginPath()
      line()
      pen.stroke()
    },
  }
}
