import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Bar, Dot, DrawnLine, Line, smooth, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { NappingCat } from "@/daydream/figures/people"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const { days, naps, revenue } = daydreamFigureCopy.dual
const napShares = [0.16, 0.24, 0.3, 0.42, 0.5, 0.6, 0.66]
const catDay = 1

export function Dual({ room: { x, y, width, height } }: FigureProps<"dual">) {
  const floor = y + height - 24
  const step = width / napShares.length
  const tall = height - 30
  const line = napShares.map(
    (_, index) =>
      [x + step * (index + 0.5), floor - (0.3 + index * 0.095 + (index % 2) * 0.03) * (height - 40)] as const,
  )
  return (
    <>
      <Line d={`M${x} ${floor}H${x + width}`} color={tone.quiet} width={1.5} {...move("wide", 360)} />
      {napShares.map((share, index) => (
        <g key={index}>
          <Bar
            x={x + step * index + 6}
            y={floor - share * tall}
            width={step - 12}
            height={share * tall}
            fill={index === 6 ? tone.accent : tone.faint}
            {...move("grow", 420 + index * 60)}
          />
          <Words
            x={x + step * (index + 0.5)}
            y={floor + 18}
            size={14}
            fill={tone.quiet}
            anchor="middle"
            {...move("fade", 420 + index * 40)}
          >
            {days[index]}
          </Words>
        </g>
      ))}
      <DrawnLine d={smooth(line)} color={tone.second} width={5} at={760} />
      {line.map(([dotX, dotY], index) => (
        <Dot key={index} x={dotX} y={dotY} r={5} fill={tone.second} {...move("pop", 840 + index * 60)} />
      ))}
      <g {...move("drop", 1050)}>
        <NappingCat x={x + step * (catDay + 0.55)} y={floor - napShares[catDay]! * tall - 1} scale={0.72} />
      </g>
      <g {...move("fade", 1100)}>
        <Bar x={x} y={y + 2} width={12} height={12} fill={tone.accent} />
        <Words x={x + 18} y={y + 13} size={15} weight={600} fill={tone.ink}>
          {naps}
        </Words>
        <Line d={`M${x + 122} ${y + 8}h16`} color={tone.second} width={5} />
        <Words x={x + 146} y={y + 13} size={15} weight={600} fill={tone.ink}>
          {revenue}
        </Words>
      </g>
    </>
  )
}
