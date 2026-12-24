import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Bar, Line, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const { quarters, moneyOf } = daydreamFigureCopy.bars
const lastMillions = 8.6

export function Bars({ room: { x, y, width, height }, random }: FigureProps<"bars">) {
  const roomy = width > 420
  const count = roomy ? 8 : 5
  const gap = roomy ? 14 : 10
  const barWidth = (width - gap * (count - 1)) / count
  const floor = y + height - 24
  return (
    <>
      <Line d={`M${x} ${floor}H${x + width}`} color={tone.quiet} width={1.5} {...move("wide", 380)} />
      {Array.from({ length: count }, (_, index) => {
        const last = index === count - 1
        const share = last ? 1 : 0.24 + (0.52 * index) / count + random() * 0.12
        const barHeight = (height - 56) * share
        const left = x + index * (barWidth + gap)
        const at = 460 + index * 65
        return (
          <g key={index}>
            <Bar
              x={left}
              y={floor - barHeight}
              width={barWidth}
              height={barHeight}
              fill={last ? tone.accent : tone.faint}
              {...move("grow", at)}
            />
            <Words
              x={left + barWidth / 2}
              y={floor + 18}
              size={14}
              fill={tone.quiet}
              anchor="middle"
              {...move("fade", at)}
            >
              {quarters[index % 4]}
            </Words>
            {(last || index === count - 2 || (roomy && index === 3)) && (
              <Words
                x={left + barWidth / 2}
                y={floor - barHeight - 9}
                size={last ? 19 : 14}
                weight={last ? 700 : 500}
                fill={last ? tone.ink : tone.quiet}
                anchor="middle"
                {...move("rise", at + 260)}
              >
                {moneyOf(lastMillions * share)}
              </Words>
            )}
          </g>
        )
      })}
    </>
  )
}
