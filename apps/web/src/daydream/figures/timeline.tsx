import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Dot, DrawnLine, Words } from "@/daydream/draw"
import type { FigureProps, Room } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { flight, move, waypoint, type Waypoint } from "@/daydream/moves"

const stops = [0, 0.33, 0.63, 0.9]

const climb = ({ x, y, width, height }: Room, part: number): readonly [number, number] => [
  x + 8 + part * (width - 70),
  y + height - 46 - (height - 92) * part ** 2.1,
]

function flightPath(room: Room): readonly Waypoint[] {
  const points = Array.from({ length: 25 }, (_, index) => climb(room, index / 24))
  return points.map(([x, y], index) => {
    const [fromX, fromY] = points[Math.max(0, index - 1)]!
    const [toX, toY] = points[Math.min(24, index + 1)]!
    return [x, y, (Math.atan2(toY - fromY, toX - fromX) * 180) / Math.PI]
  })
}

function Rocket({ path }: { path: readonly Waypoint[] }) {
  return (
    <g data-part="flyer" style={{ transform: waypoint(path.at(-1)!) }} {...flight(path, 620)}>
      <path d="M-24 0-52-6-44 0-52 6z" fill="var(--dream-flame)" />
      <path d="M-20-9-32-20v13zM-20 9-32 20V7z" fill={tone.accent} />
      <path d="M-26-9H4Q24-8 34 0 24 8 4 9h-30z" fill={tone.ink} />
      <circle cx="6" r="4.6" fill={tone.paper} />
    </g>
  )
}

export function Timeline({ room, detail: { steps = daydreamFigureCopy.timeline.steps } }: FigureProps<"timeline">) {
  const path = flightPath(room)
  const line = path.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join("")
  return (
    <>
      <DrawnLine d={line} color={tone.faint} width={12} at={340} />
      <DrawnLine d={line} color={tone.accent} width={4} at={520} />
      {steps.map(([day, what], index) => {
        const [x, y] = climb(room, stops[index] ?? 1)
        const last = index === steps.length - 1
        const at = 560 + index * 170
        const label = { x: last ? x - 26 : x - 6, anchor: last ? "end" : "start" } as const
        return (
          <g key={day}>
            <Dot x={x} y={y} r={9} fill={tone.paper} stroke={tone.accent} strokeWidth={4} {...move("pop", at)} />
            <g {...move("rise", at + 90)}>
              <Words {...label} y={last ? y - 20 : y + 32} size={18} weight={700} fill={tone.ink}>
                {day}
              </Words>
              <Words {...label} y={last ? y - 3 : y + 50} size={14} fill={tone.quiet}>
                {what}
              </Words>
            </g>
          </g>
        )
      })}
      <Rocket path={path} />
    </>
  )
}
