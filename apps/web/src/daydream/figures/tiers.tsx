import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Bar, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const chosen = 1

export function Tiers({
  room: { x, y, width, height },
  detail: { plans = daydreamFigureCopy.tiers.plans },
}: FigureProps<"tiers">) {
  const columnWidth = (width - 24) / 3
  if (columnWidth < 130) {
    const rowHeight = (height - 20) / 3
    return plans.map(([name, price, first], index) => {
      const top = y + index * (rowHeight + 10)
      const ink = index === chosen ? tone.onAccent : tone.ink
      const at = 420 + index * 110
      return (
        <g key={name} fill={ink}>
          <Bar
            x={x}
            y={top}
            width={width}
            height={rowHeight}
            fill={index === chosen ? tone.accent : tone.faint}
            {...move("stretch", at)}
          />
          <Words x={x + 16} y={top + rowHeight / 2 - 3} size={21} weight={700} {...move("rise", at + 260)}>
            {name}
          </Words>
          <Words x={x + 16} y={top + rowHeight / 2 + 19} size={14} {...move("rise", at + 320)}>
            {first}
          </Words>
          <Words
            x={x + width - 16}
            y={top + rowHeight / 2 + 16}
            size={46}
            weight={700}
            anchor="end"
            letterSpacing={-2}
            {...move("rise", at + 360)}
          >
            {price}
          </Words>
        </g>
      )
    })
  }
  return plans.map(([name, price, ...rows], index) => {
    const drop = index === chosen ? 0 : 22
    const left = x + index * (columnWidth + 12)
    const top = y + drop
    const at = 420 + index * 110
    return (
      <g key={name} fill={index === chosen ? tone.onAccent : tone.ink}>
        <Bar
          x={left}
          y={top}
          width={columnWidth}
          height={height - drop}
          fill={index === chosen ? tone.accent : tone.faint}
          {...move("stretch", at)}
        />
        <Words x={left + 14} y={top + 30} size={16} weight={600} {...move("rise", at + 260)}>
          {name}
        </Words>
        <Words x={left + 12} y={top + 84} size={48} weight={700} letterSpacing={-2} {...move("rise", at + 330)}>
          {price}
        </Words>
        {rows.map((row, line) => (
          <Words key={row} x={left + 14} y={top + 116 + line * 22} size={15} {...move("rise", at + 420 + line * 60)}>
            {row}
          </Words>
        ))}
      </g>
    )
  })
}
