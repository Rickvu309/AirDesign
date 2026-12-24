import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { arc, Bar, DrawnLine, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const fills = [tone.accent, tone.second, tone.quiet, tone.faint]

export function Donut({
  room: { x, y, width, height },
  detail: { parts = daydreamFigureCopy.donut.parts },
}: FigureProps<"donut">) {
  const named = width > 380
  const outer = Math.min(named ? width / 3.2 : width / 2, height / 2) - 4
  const band = outer * 0.42
  const centerX = x + outer + 2
  const centerY = y + height / 2
  const starts = parts.map((_, index) => parts.slice(0, index).reduce((sum, [, percent]) => sum + percent, 0) / 100)
  return (
    <>
      {parts.map(([name, percent], index) => {
        const start = starts[index]!
        const line = y + (index + 0.5) * (height / parts.length) + 8
        return (
          <g key={name}>
            <DrawnLine
              d={arc(centerX, centerY, outer - band / 2, start + 0.004, start + percent / 100 - 0.004)}
              color={fills[index] ?? tone.faint}
              width={band}
              strokeLinecap="butt"
              at={420 + index * 130}
            />
            {named && (
              <g {...move("rise", 620 + index * 110)}>
                <Bar x={centerX + outer + 34} y={line - 17} width={6} height={24} fill={fills[index]} />
                <Words x={centerX + outer + 52} y={line + 2} size={25} weight={700} fill={tone.ink}>
                  {`${String(percent)}%`}
                </Words>
                <Words x={centerX + outer + 116} y={line} size={17} fill={tone.ink}>
                  {name}
                </Words>
              </g>
            )}
          </g>
        )
      })}
      <Words
        x={centerX}
        y={centerY + outer * 0.13}
        size={outer * 0.36}
        weight={700}
        fill={tone.ink}
        anchor="middle"
        {...move("pop", 780)}
      >
        {`${String(parts[0]?.[1])}%`}
      </Words>
    </>
  )
}
