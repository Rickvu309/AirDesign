import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Dot, DrawnLine, Line, smooth, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { Placed } from "@/daydream/figures/placed"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const { first, peak, last } = daydreamFigureCopy.coffee
const shares = [0.1, 0.95, 0.08]

export function Coffee({ room: { x, y, width, height } }: FigureProps<"coffee">) {
  const cup = height / 184
  const left = x + width * 0.46
  const reach = width * 0.54
  const floor = y + height - 24
  const points = shares.map((share, index) => [left + (index / 2) * reach, floor - share * (height - 58)] as const)
  const [peakX, peakY] = points[1]!
  return (
    <>
      <Placed transform={`translate(${x + 4} ${y + height}) scale(${cup})`}>
        <g {...move("rise", 380)}>
          <Line d="M156-98q46 0 46 30t-58 30" color={tone.ink} width={11} />
          <path d="M0-128H158V-44q0 38-38 38H38Q0-6 0-44z" fill={tone.ink} />
        </g>
        <path d="M10-114H148V-46q0 30-30 30H40Q10-16 10-46z" fill="var(--dream-coffee)" {...move("grow", 640)} />
        {[40, 79, 118].map((across, index) => (
          <DrawnLine
            key={across}
            d={`M${across}-140q-9-10 0-20t0-18`}
            color={tone.accent}
            width={4}
            at={860 + index * 90}
          />
        ))}
      </Placed>
      <Line d={`M${left} ${floor}H${left + reach}`} color={tone.quiet} width={1.5} {...move("wide", 480)} />
      <DrawnLine d={smooth(points)} color={tone.accent} width={6} at={700} />
      <Dot x={peakX} y={peakY} r={8} fill={tone.ink} {...move("pop", 1040)} />
      <Words x={peakX} y={peakY - 16} size={17} weight={700} fill={tone.ink} anchor="middle" {...move("rise", 1080)}>
        {peak}
      </Words>
      <Words x={left} y={floor + 18} size={14} fill={tone.quiet} {...move("fade", 560)}>
        {first}
      </Words>
      <Words x={left + reach} y={floor + 18} size={14} fill={tone.quiet} anchor="end" {...move("fade", 560)}>
        {last}
      </Words>
    </>
  )
}
