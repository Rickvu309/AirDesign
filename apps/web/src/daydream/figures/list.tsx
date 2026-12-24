import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Line, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

export function List({
  room: { x, y, width, height },
  detail: { rows = daydreamFigureCopy.list.rows, inset = 44 },
}: FigureProps<"list">) {
  const wide = width > 420
  const rowHeight = height / rows.length
  const big = Math.min(rowHeight * 0.62, 34)
  return rows.map(([mark, text, end], index) => {
    const top = y + index * rowHeight
    const middle = top + rowHeight / 2
    const at = 400 + index * 130
    return (
      <g key={mark}>
        <Line d={`M${x} ${top}H${x + width}`} color={tone.ink} width={index === 0 ? 3 : 1} {...move("wide", at)} />
        <Words
          x={x}
          y={middle + big * 0.34}
          size={big * 0.8}
          weight={700}
          fill={tone.accent}
          {...move("rise", at + 120)}
        >
          {mark}
        </Words>
        <Words
          x={x + inset}
          y={middle + big * 0.3}
          size={wide ? 23 : 18}
          weight={600}
          fill={tone.ink}
          {...move("rise", at + 170)}
        >
          {text}
        </Words>
        {wide && (
          <Words x={x + width} y={middle + 6} size={15} fill={tone.quiet} anchor="end" {...move("fade", at + 260)}>
            {end}
          </Words>
        )}
      </g>
    )
  })
}
