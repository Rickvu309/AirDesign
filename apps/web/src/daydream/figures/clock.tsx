import { arc, Dot, Line, ring } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { Placed } from "@/daydream/figures/placed"
import { accentIsInk, tone } from "@/daydream/looks"
import { move, turnAbout } from "@/daydream/moves"

export function Clock({ room: { x, y, width, height }, look, detail: { part = 0.3 } }: FigureProps<"clock">) {
  const radius = Math.min(width, height) / 2
  const centerX = x + width / 2
  const centerY = y + height / 2
  const ticks = (count: number, length: number, thickness: number) => {
    const share = (thickness * count) / (2 * Math.PI * radius)
    return (
      <Line
        d={ring(centerX, centerY, radius - 5 - length / 2)}
        color={tone.ink}
        width={length}
        pathLength={count}
        strokeDasharray={`${share} ${1 - share}`}
        strokeDashoffset={share / 2}
        strokeLinecap="butt"
        {...move("fade", 480)}
      />
    )
  }
  const hand = (turn: number, length: number, thickness: number, at: number) => (
    <Placed transform={`rotate(${turn * 360} ${centerX} ${centerY})`}>
      <Line
        d={`M${centerX} ${centerY}v${-length}`}
        color={tone.ink}
        width={thickness}
        {...turnAbout(centerX, centerY, at)}
      />
    </Placed>
  )
  return (
    <>
      <Dot x={centerX} y={centerY} r={radius} fill={tone.faint} {...move("pop", 360)} />
      <path
        d={`${arc(centerX, centerY, radius, 0, part)}L${centerX} ${centerY}z`}
        fill={accentIsInk(look) ? tone.second : tone.accent}
        {...move("fade", 820)}
      />
      {ticks(60, 5, 1.6)}
      {ticks(12, 14, 3)}
      {hand(0, radius * 0.52, 9, 520)}
      {hand(part, radius * 0.78, 5, 600)}
      <Dot x={centerX} y={centerY} r={10} fill={tone.ink} {...move("pop", 480)} />
    </>
  )
}
