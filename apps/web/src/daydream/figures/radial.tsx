import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Line, ring, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { Placed } from "@/daydream/figures/placed"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const copy = daydreamFigureCopy.radial
const shares = [0.42, 0.5, 0.46, 0.62, 0.7, 0.58, 0.48, 0.66, 0.8, 0.86, 1, 0.9]
const best = shares.indexOf(1)
const halfSin = Math.sin(0.226)
const halfCos = Math.cos(0.226)

export function Radial({ room: { x, y, width, height }, detail: { year = copy.year } }: FigureProps<"radial">) {
  const outer = Math.min(width, height) / 2 - 14
  const inner = outer * 0.38
  const centerX = x + width / 2
  const centerY = y + height / 2
  const corner = (radius: number, side: number) =>
    `${(centerX + side * radius * halfSin).toFixed(1)} ${(centerY - radius * halfCos).toFixed(1)}`
  return (
    <>
      {[outer * 0.72, outer].map((radius) => (
        <Line key={radius} d={ring(centerX, centerY, radius)} color={tone.faint} width={1.5} {...move("fade", 360)} />
      ))}
      {shares.map((share, index) => {
        const tip = inner + (outer - inner) * share
        const turn = ((index + 0.5) / 12) * 360
        const angle = (turn * Math.PI) / 180
        return (
          <g key={index}>
            <Placed transform={`rotate(${turn} ${centerX} ${centerY})`}>
              <path
                d={`M${corner(inner, -1)}L${corner(tip, -1)}A${tip} ${tip} 0 0 1 ${corner(tip, 1)}L${corner(inner, 1)}A${inner} ${inner} 0 0 0 ${corner(inner, -1)}z`}
                fill={index === best ? tone.accent : index > 7 ? tone.second : tone.faint}
                {...move("grow", 420 + index * 50)}
              />
            </Placed>
            <Words
              x={centerX + (outer + 13) * Math.sin(angle)}
              y={centerY - (outer + 13) * Math.cos(angle) + 5}
              size={14}
              weight={index === best ? 700 : 500}
              fill={index === best ? tone.ink : tone.quiet}
              anchor="middle"
              {...move("fade", 460 + index * 50)}
            >
              {copy.months[index]}
            </Words>
          </g>
        )
      })}
      <Words x={centerX} y={centerY + 9} size={26} weight={700} fill={tone.ink} anchor="middle" {...move("pop", 560)}>
        {year}
      </Words>
    </>
  )
}
