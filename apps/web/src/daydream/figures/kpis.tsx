import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Bar, DrawnLine, smooth, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const gap = 10
const falling = 3

export function Kpis({ room: { x, y, width, height }, random }: FigureProps<"kpis">) {
  const wide = width > 420
  const columns = wide ? 3 : 2
  const cellWidth = (width - gap * (columns - 1)) / columns
  const cellHeight = (height - gap * (6 / columns - 1)) / (6 / columns)
  return daydreamFigureCopy.kpis.numbers.map(([figure, name], index) => {
    const left = x + (index % columns) * (cellWidth + gap)
    const top = y + Math.floor(index / columns) * (cellHeight + gap)
    const hot = index === 0
    const ink = hot ? tone.onAccent : tone.ink
    const at = 400 + index * 85
    const slope = index === falling ? -3.4 : 3.4
    const trend = Array.from(
      { length: 6 },
      (_, point) =>
        [
          left + cellWidth - 67 + point * 11,
          top + cellHeight * 0.5 - point * slope - random() * 9 - (index === falling ? 14 : -6),
        ] as const,
    )
    return (
      <g key={name} fill={ink}>
        <Bar
          x={left}
          y={top}
          width={cellWidth}
          height={cellHeight}
          fill={hot ? tone.accent : tone.faint}
          {...move("stretch", at)}
        />
        <Words
          x={left + 12}
          y={top + cellHeight * 0.52}
          size={29}
          weight={700}
          letterSpacing={-1}
          {...move("rise", at + 240)}
        >
          {figure}
        </Words>
        <Words x={left + 12} y={top + cellHeight - 13} size={14} {...move("rise", at + 300)}>
          {name}
        </Words>
        {wide && <DrawnLine d={smooth(trend)} color={ink} width={2.5} at={at + 300} />}
      </g>
    )
  })
}
