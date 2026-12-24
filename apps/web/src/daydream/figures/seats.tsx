import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Bar, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { Cat, Person } from "@/daydream/figures/people"
import { slideWidth } from "@/daydream/lettering"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

export function Seats({
  room: { x, y, width, height },
  detail: { cats = false, names = daydreamFigureCopy.seats.names },
}: FigureProps<"seats">) {
  const Sitter = cats ? Cat : Person
  const sitting = names.slice(0, width > 420 ? 5 : 3)
  const step = width / sitting.length
  const scale = Math.min(step / 86, (height - 46) / 112)
  const table = y + height - 40
  return (
    <>
      <svg width={slideWidth} height={table}>
        {sitting.map((_, index) => (
          <g key={index} {...move("walk", 340 + (sitting.length - index) * 110)}>
            <Sitter x={x + step * (index + 0.5)} y={table - 24 * scale} scale={scale} index={index} />
          </g>
        ))}
      </svg>
      <Bar x={x - 8} y={table} width={width + 16} height={7} fill={tone.ink} {...move("wide", 380)} />
      {sitting.map(([name, role], index) => (
        <g key={index}>
          <Words
            x={x + step * (index + 0.5)}
            y={table + 25}
            size={16}
            weight={700}
            fill={tone.ink}
            anchor="middle"
            {...move("rise", 1150 + index * 40)}
          >
            {name}
          </Words>
          <Words
            x={x + step * (index + 0.5)}
            y={table + 41}
            size={13}
            fill={tone.quiet}
            anchor="middle"
            {...move("fade", 1220 + index * 40)}
          >
            {role}
          </Words>
        </g>
      ))}
    </>
  )
}
