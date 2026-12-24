import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const shares = [1, 0.58, 0.5, 0.27]
const visits = daydreamFigureCopy.funnel.steps.map(([name, count], index) => [name, count, shares[index]!] as const)

export function Funnel({ room: { x, y, width, height }, detail: { steps = visits, hot = 1 } }: FigureProps<"funnel">) {
  const wide = width > 420
  const mouth = wide ? width * 0.68 : width
  const center = x + mouth / 2
  const rowHeight = height / steps.length
  return steps.map(([name, count, share], index) => {
    const top = y + index * rowHeight
    const middle = top + rowHeight / 2
    const upper = (mouth * share) / 2
    const lower = (mouth * (steps[index + 1]?.[2] ?? share * 0.82)) / 2
    const leaky = index === hot
    const at = 420 + index * 130
    return (
      <g key={name}>
        <path
          d={`M${center - upper} ${top}H${center + upper}L${center + lower} ${top + rowHeight - 5}H${center - lower}z`}
          fill={leaky ? tone.accent : tone.faint}
          {...move("hang", at)}
        />
        <g fill={leaky ? tone.onAccent : tone.ink} {...move("rise", at + 220)}>
          <Words x={center} y={middle + (wide ? 5 : -2)} size={20} weight={700} anchor="middle">
            {count}
          </Words>
          {!wide && (
            <Words x={center} y={middle + 17} size={14} anchor="middle">
              {name}
            </Words>
          )}
        </g>
        {wide && (
          <Words
            x={x + mouth + 18}
            y={middle + 4}
            size={17}
            weight={leaky ? 700 : 500}
            fill={tone.ink}
            {...move("side", at + 260)}
          >
            {name}
          </Words>
        )}
      </g>
    )
  })
}
