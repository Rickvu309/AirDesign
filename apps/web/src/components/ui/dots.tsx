import type { CSSProperties } from "react"
import { cn } from "@/lib/class-names"
import "./dots.css"

const walk = [0, 1, 2, 3, 7, 6, 5, 9, 10, 11, 15, 14, 13, 12, 8, 4]
const stepMs = 75
const half = walk.length / 2

function dotAt(cell: number): CSSProperties {
  const step = walk.indexOf(cell)
  const behind = (half - step + walk.length) % walk.length
  return {
    "--ink": `var(--dots-${half - Math.abs(step - half)})`,
    "--rest": Math.min(1, Math.max(0, (6.5 - behind) / 3.5)).toFixed(2),
    "--start": `${(step - walk.length) * stepMs}ms`,
  } as CSSProperties
}

const dots = walk.map((_, cell) => dotAt(cell))

export function Dots({ size, still = false }: { readonly size: 15 | 19 | 23 | 31; readonly still?: boolean }) {
  return (
    <span aria-hidden="true" data-dots="" className={cn("dots", still && "dots-still")} style={{ width: size }}>
      {dots.map((dot, cell) => (
        <i key={cell} style={dot} />
      ))}
    </span>
  )
}
