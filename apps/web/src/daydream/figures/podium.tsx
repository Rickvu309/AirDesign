import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Bar, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const steps = [
  { place: "2", share: 0.5, at: 560 },
  { place: "1", share: 0.78, at: 800 },
  { place: "3", share: 0.34, at: 430 },
]

export function Podium({
  room: { x, y, width, height },
  detail: { who = daydreamFigureCopy.podium.who },
}: FigureProps<"podium">) {
  const stepWidth = (width - 12) / 3
  return steps.map(({ place, share, at }, index) => {
    const first = place === "1"
    const top = y + height * (1 - share)
    const left = x + index * (stepWidth + 6)
    const middle = left + stepWidth / 2
    return (
      <g key={place}>
        <Bar
          x={left}
          y={top}
          width={stepWidth}
          height={height * share}
          fill={first ? tone.accent : tone.faint}
          {...move("grow", at)}
        />
        <Words
          x={middle}
          y={y + height - (first ? 22 : 14)}
          size={first ? 82 : 50}
          weight={700}
          fill={first ? tone.onAccent : tone.ink}
          anchor="middle"
          {...move("rise", at + 260)}
        >
          {place}
        </Words>
        <Words
          x={middle}
          y={top - 12}
          size={first ? 22 : 16}
          weight={first ? 700 : 500}
          fill={tone.ink}
          anchor="middle"
          {...move("drop", at + 380)}
        >
          {who[index]}
        </Words>
      </g>
    )
  })
}
