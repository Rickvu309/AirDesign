import type { FigureProps } from "@/daydream/figures/figure"
import { Placed } from "@/daydream/figures/placed"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

export function Hundred({ room: { x, y, width, height }, detail: { yes = 87 } }: FigureProps<"hundred">) {
  const columns = width > height * 2 ? 20 : 10
  const rows = 100 / columns
  const [stepX, stepY] = [width / columns, height / rows]
  const scale = Math.min(stepX, stepY) / 29
  return Array.from({ length: columns }, (_, column) => (
    <g key={column} {...move("pop", 400 + (column * 700) / columns)}>
      {Array.from({ length: rows }, (_, row) => (
        <Placed
          key={row}
          transform={`translate(${x + (column + 0.5) * stepX} ${y + (row + 0.5) * stepY}) scale(${scale})`}
          {...(column * rows + row < yes ? { fill: tone.accent } : { fill: tone.quiet, opacity: 0.4 })}
        >
          <path d="M0-11a5 5 0 1 0 .01 0zM-8 11V6q0-6 8-6t8 6v5z" />
        </Placed>
      ))}
    </g>
  ))
}
