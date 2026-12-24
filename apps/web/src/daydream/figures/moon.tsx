import { Dot, DrawnLine, Line } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { Placed } from "@/daydream/figures/placed"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const stars = [
  [0.05, 0.2],
  [0.16, 0.7],
  [0.3, 0.1],
  [0.9, 0.15],
  [0.96, 0.62],
  [0.38, 0.62],
  [0.86, 0.9],
] as const
const craters = [
  [-40, -20, 18],
  [-10, 45, 24],
  [15, -50, 12],
] as const

export function Moon({ room: { x, y, width, height } }: FigureProps<"moon">) {
  const radius = height * 0.37
  const centerX = x + width * 0.66
  const centerY = y + height * 0.61
  const top = centerY - radius
  return (
    <>
      {stars.map(([across, down], index) => (
        <Placed
          key={index}
          transform={`translate(${x + across * width} ${y + down * height}) scale(${0.5 + (index % 3) * 0.3})`}
        >
          <path d="M0-12Q1-1 12 0 1 1 0 12-1 1-12 0-1-1 0-12z" fill={tone.ink} {...move("pop", 380 + index * 60)} />
        </Placed>
      ))}
      <Placed transform={`translate(${centerX} ${centerY}) scale(${radius / 100})`}>
        <g {...move("pop", 420)}>
          <Dot x={0} y={0} r={100} fill="var(--dream-moon)" stroke="var(--dream-moon-shade)" strokeWidth={3} />
          <path d="M0-100a100 100 0 0 1 0 200 125 125 0 0 0 0-200z" fill="var(--dream-moon-shade)" />
          {craters.map(([across, down, size]) => (
            <Dot key={size} x={across} y={down} r={size} fill="var(--dream-crater)" />
          ))}
        </g>
      </Placed>
      <DrawnLine
        d={`M${x} ${y + height}Q${x + width * 0.2} ${y + height * 0.1} ${centerX - 8} ${top - 4}`}
        color={tone.accent}
        width={4}
        at={600}
      />
      <g {...move("drop", 1080)}>
        <Line d={`M${centerX} ${top + 2}v-44`} color={tone.ink} width={3} />
        <path d={`M${centerX + 1} ${top - 42}h34l-8 11 8 11h-34z`} fill={tone.accent} />
      </g>
    </>
  )
}
