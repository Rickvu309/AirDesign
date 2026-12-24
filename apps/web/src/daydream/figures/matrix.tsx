import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Dot, DrawnLine, Line, ring, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"
import { clamp } from "@/daydream/measure"

const copy = daydreamFigureCopy.matrix
const spots = [
  [-0.74, 0.7],
  [0.52, 0.5],
  [-0.42, 0.3],
  [-0.72, -0.42],
] as const
const rivals = copy.them.map((name, index) => [name, ...spots[index]!] as const)
const letterWidth = 9

export function Matrix({
  room: { x, y, width, height },
  detail: { axes: [left, right, bottom, top] = copy.axes, them = rivals, us = copy.us },
}: FigureProps<"matrix">) {
  const middle = x + width / 2
  const center = y + height / 2
  const usX = middle + width * 0.27
  const usY = center - height * 0.27
  const usSize = Math.min(40, height * 0.17)
  const axisWords = { size: 14, fill: tone.quiet, ...move("fade", 620) }
  return (
    <>
      <DrawnLine d={`M${x} ${center}H${x + width}`} color={tone.quiet} width={1.5} at={360} />
      <DrawnLine d={`M${middle} ${y + height}V${y}`} color={tone.quiet} width={1.5} at={420} />
      <Words x={x} y={center - 8} {...axisWords}>
        {left}
      </Words>
      <Words x={x + width} y={center - 8} anchor="end" {...axisWords}>
        {right}
      </Words>
      <Words x={middle + 8} y={y + height - 2} {...axisWords}>
        {bottom}
      </Words>
      <Words x={middle + 8} y={y + 12} {...axisWords}>
        {top}
      </Words>
      {them.map(([name, across, down], index) => {
        const dotX = middle + (across * width) / 2
        const dotY = center + (down * height) / 2
        const wide = name.length * letterWidth
        const from = across < 0 ? x : middle + 8
        const until = across < 0 ? middle - 8 : x + width
        const beside = dotX + 14 + wide <= until
        return (
          <g key={name} fill={tone.ink} {...move("pop", 620 + index * 90)}>
            <Dot x={dotX} y={dotY} r={8} />
            <Words
              x={beside ? dotX + 14 : clamp(dotX, from + wide / 2, until - wide / 2)}
              y={beside ? dotY + 5 : dotY + 24}
              size={15}
              anchor={beside ? "start" : "middle"}
            >
              {name}
            </Words>
          </g>
        )
      })}
      <g {...move("pop", 1040)}>
        <Dot x={usX} y={usY} r={usSize} fill={tone.accent} />
        <Words x={usX} y={usY + 6} size={18} weight={700} fill={tone.onAccent} anchor="middle">
          {us}
        </Words>
      </g>
      <Line d={ring(usX, usY, usSize + 10)} color={tone.accent} {...move("pop", 1150)} />
    </>
  )
}
