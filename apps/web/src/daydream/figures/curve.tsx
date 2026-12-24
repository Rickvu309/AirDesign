import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Dot, DrawnLine, Line, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const { note, months, end: fallback } = daydreamFigureCopy.curve

export function Curve({ room: { x, y, width, height }, detail: { end = fallback } }: FigureProps<"curve">) {
  const floor = y + height - 24
  const reach = width - 14
  const tall = height - 64
  const at = (along: number, share: number) => [x + along * reach, floor - share * tall] as const
  const [turnX, turnY] = at(4 / 7, 0.13)
  const [endX, endY] = at(1, 0.96)
  const line = `M${x} ${floor}C${[at(0.2, 0.05), at(0.4, 0.1), [turnX, turnY], at(0.74, 0.16), at(0.88, 0.44), [endX, endY]].join(" ")}`
  const noteTop = y + height * 0.34
  const named = width > 400 ? months : [months[0], months[3]]
  return (
    <>
      {[1, 2, 3].map((row) => (
        <Line
          key={row}
          d={`M${x} ${floor - (row * tall) / 3}H${x + width}`}
          color={tone.faint}
          width={1}
          {...move("wide", 380 + row * 50)}
        />
      ))}
      <Line d={`M${x} ${floor}H${x + width}`} color={tone.quiet} width={1.5} {...move("wide", 380)} />
      <g opacity=".16">
        <path d={`${line}V${floor}H${x}z`} fill={tone.accent} {...move("fade", 1050)} />
      </g>
      <DrawnLine d={`M${x} ${floor}L${endX} ${floor - tall * 0.42}`} color={tone.quiet} at={620} />
      <DrawnLine d={line} color={tone.accent} width={6} at={560} />
      <Line d={`M${turnX} ${turnY - 10}V${noteTop}`} color={tone.ink} width={1.5} {...move("grow", 900)} />
      <Words x={turnX - 8} y={noteTop + 11} size={15} weight={600} fill={tone.ink} anchor="end" {...move("rise", 960)}>
        {note}
      </Words>
      <Dot x={endX} y={endY} r={9} fill={tone.accent} {...move("pop", 1180)} />
      <Words x={endX + 9} y={endY - 18} size={26} weight={700} fill={tone.ink} anchor="end" {...move("pop", 1240)}>
        {end}
      </Words>
      {named.map((month, index) => (
        <Words
          key={month}
          x={x + (index / (named.length - 1)) * reach}
          y={floor + 18}
          size={14}
          fill={tone.quiet}
          anchor={index === 0 ? "start" : index === named.length - 1 ? "end" : "middle"}
          {...move("fade", 500 + index * 60)}
        >
          {month}
        </Words>
      ))}
    </>
  )
}
