import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Bar, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const { days, first, last } = daydreamFigureCopy.heat
const weeks = 13
const gap = 5

export function Heat({ room: { x, y, width, height }, random }: FigureProps<"heat">) {
  const left = x + 40
  const top = y + 24
  const cellWidth = (width - 40 - gap * (weeks - 1)) / weeks
  const cellHeight = (height - 26 - gap * (days.length - 1)) / days.length
  return (
    <>
      <Words x={left} y={y + 12} size={14} fill={tone.quiet} {...move("fade", 460)}>
        {first}
      </Words>
      <Words x={x + width} y={y + 12} size={15} weight={700} fill={tone.ink} anchor="end" {...move("rise", 1080)}>
        {last}
      </Words>
      {days.map((day, row) => (
        <Words
          key={day}
          x={x}
          y={top + row * (cellHeight + gap) + cellHeight / 2 + 5}
          size={14}
          fill={tone.quiet}
          {...move("fade", 380 + row * 40)}
        >
          {day}
        </Words>
      ))}
      {Array.from({ length: weeks }, (_, week) => (
        <g key={week} fill={week > 10 ? tone.accent : tone.ink} {...move("drop", 400 + week * 48)}>
          {days.map((day, row) => (
            <Bar
              key={day}
              x={left + week * (cellWidth + gap)}
              y={top + row * (cellHeight + gap)}
              width={cellWidth}
              height={cellHeight}
              opacity={week > 10 ? 1 : (0.08 + random() * 0.24 + week * 0.012).toFixed(2)}
            />
          ))}
        </g>
      ))}
    </>
  )
}
