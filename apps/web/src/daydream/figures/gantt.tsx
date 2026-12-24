import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Bar, Dot, Line, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const { months, streams } = daydreamFigureCopy.gantt
const spans = [
  [0, 0.3],
  [0.16, 0.36],
  [0.36, 0.44],
  [0.62, 0.24],
  [0.84, 0.16],
] as const
const planned = spans.map(([start, length], index) => [streams[index]!, start, length] as const)
const today = 0.47

export function Gantt({ room: { x, y, width, height }, detail: { rows = planned } }: FigureProps<"gantt">) {
  const left = x + (width > 420 ? 96 : 84)
  const span = x + width - left
  const rowHeight = (height - 22) / rows.length
  const barHeight = Math.min(28, rowHeight - 9)
  const now = left + span * today
  return (
    <>
      {[...months, ""].map((month, index) => (
        <g key={index}>
          <Line
            d={`M${left + (span * index) / months.length} ${y + 18}V${y + height}`}
            color={tone.faint}
            width={1}
            {...move("hang", 340 + index * 40)}
          />
          <Words
            x={left + (span * index) / months.length + 5}
            y={y + 10}
            size={14}
            fill={tone.quiet}
            {...move("fade", 380 + index * 40)}
          >
            {month}
          </Words>
        </g>
      ))}
      {rows.map(([name, start, length], index) => {
        const top = y + 24 + index * rowHeight + (rowHeight - barHeight) / 2
        const critical = index === 2 || index === rows.length - 1
        return (
          <g key={name}>
            <Words
              x={x}
              y={top + barHeight / 2 + 5}
              size={15}
              weight={critical ? 700 : 500}
              fill={tone.ink}
              {...move("side", 420 + index * 70)}
            >
              {name}
            </Words>
            <Bar
              x={left + span * start}
              y={top}
              width={span * length}
              height={barHeight}
              rx={3}
              fill={critical ? tone.accent : tone.quiet}
              {...move("wide", 520 + index * 110)}
            />
          </g>
        )
      })}
      <Line d={`M${now} ${y + 18}V${y + height}`} color={tone.ink} {...move("hang", 1050)} />
      <Dot x={now} y={y + 18} r={5} fill={tone.ink} {...move("pop", 1050)} />
    </>
  )
}
